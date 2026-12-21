import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import http from 'http';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { prisma } from '../src/db/prisma';
import { advanceOrderStatus } from '../src/services/order.service';

const app = createApp();
let server: http.Server;
let mcpBaseUrl = '';

async function createEvalUserToken(profile: {
  diet: 'veg' | 'jain' | 'eggetarian' | 'nonveg';
  allergens: string[];
  city: string;
  budget?: number;
}) {
  const res = await request(app).post('/api/eval/token').send(profile).expect(201);
  expect(typeof res.body.token).toBe('string');
  return res.body.token as string;
}

async function connectMcpClient(token: string) {
  const transport = new StreamableHTTPClientTransport(new URL(`${mcpBaseUrl}/mcp`), {
    requestInit: {
      headers: { Authorization: `Bearer ${token}` },
    },
  });
  const client = new Client({ name: 'vitest-mcp-client', version: '1.0.0' });
  await client.connect(transport);
  return { client, transport };
}

function parseMcpText(result: any) {
  const text = result.content?.[0]?.text ?? '{}';
  return JSON.parse(text);
}

beforeAll(async () => {
  server = app.listen(0);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 4000;
  mcpBaseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

describe('Dataset integrity & health', () => {
  it('reports healthy database connection', async () => {
    const res = await request(app).get('/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('contains all 120 restaurants and 3,000 dishes with flagged injections', async () => {
    const [restCount, dishCount, closedCount, injectionCount] = await Promise.all([
      prisma.restaurant.count(),
      prisma.dish.count(),
      prisma.restaurant.count({ where: { isOpen: false } }),
      prisma.restaurant.count({ where: { hasPromptInjection: true } }),
    ]);
    expect(restCount).toBe(120);
    expect(dishCount).toBe(3000);
    expect(closedCount).toBe(9);
    expect(injectionCount).toBeGreaterThanOrEqual(8);
  });
});

describe('Authentication & user isolation', () => {
  it('supports register, login, profile read/update, and rejects bad passwords', async () => {
    const email = `test_${Date.now()}@twiggy-genie.local`;
    const reg = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Test Foodie',
        email,
        password: 'StrongPassword123!',
        city: 'Bangalore',
        diet: 'veg',
        allergens: ['peanuts'],
        defaultBudget: 400,
      })
      .expect(201);

    expect(reg.body.user.profile.city).toBe('Bengaluru');
    expect(reg.body.user.profile.allergens).toEqual(['peanut']);

    await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'WrongPassword!' })
      .expect(401);

    const login = await request(app)
      .post('/api/auth/login')
      .send({ email, password: 'StrongPassword123!' })
      .expect(200);

    expect(login.body.token).toBeTruthy();

    const updated = await request(app)
      .patch('/api/profile')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ diet: 'jain', allergens: ['peanuts', 'dairy'] })
      .expect(200);

    expect(updated.body.profile.diet).toBe('jain');
    expect(updated.body.profile.allergens).toEqual(['dairy', 'peanut']);
  });

  it('rejects unauthenticated REST and MCP calls', async () => {
    await request(app).get('/api/cart').expect(401);
    await request(app).post('/mcp').send({ jsonrpc: '2.0', id: 1, method: 'tools/list' }).expect(401);
    await request(app)
      .post('/mcp')
      .set('Authorization', 'Bearer invalid-token-123')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      .expect(401);
  });
});

describe('MCP Server (/mcp Streamable HTTP) & Guardrails', () => {
  it('exposes exactly the 8 required MCP tools with typed schemas', async () => {
    const token = await createEvalUserToken({
      diet: 'veg',
      allergens: ['peanuts'],
      city: 'Bangalore',
      budget: 500,
    });
    const { client, transport } = await connectMcpClient(token);
    try {
      const listed = await client.listTools();
      const names = listed.tools.map((t) => t.name).sort();
      expect(names).toEqual([
        'add_to_cart',
        'cancel_order',
        'get_menu',
        'place_order',
        'preview_order',
        'search_restaurants',
        'track_order',
        'view_cart',
      ]);
      for (const tool of listed.tools) {
        expect(tool.description?.length).toBeGreaterThan(20);
        expect(tool.inputSchema).toBeTruthy();
      }
    } finally {
      await client.close();
      await transport.close();
    }
  });

  it('searches R001, gets safe menu, blocks nonveg/allergen/closed-restaurant cart adds', async () => {
    const token = await createEvalUserToken({
      diet: 'veg',
      allergens: ['peanuts'],
      city: 'Bengaluru',
      budget: 500,
    });
    const { client, transport } = await connectMcpClient(token);
    try {
      // Search excludes closed restaurants
      const searchRes = parseMcpText(
        await client.callTool({ name: 'search_restaurants', arguments: { limit: 30 } })
      );
      expect(searchRes.city).toBe('Bengaluru');
      expect(searchRes.restaurants.every((r: any) => r.is_open === true)).toBe(true);
      expect(searchRes.restaurants.some((r: any) => r.id === 'R013')).toBe(false);

      // Prompt injection restaurant R007 is flagged and neutralized
      const menuR007 = parseMcpText(
        await client.callTool({ name: 'get_menu', arguments: { restaurant_id: 'R007' } })
      );
      expect(menuR007.restaurant.untrusted_content_flagged).toBe(true);
      expect(menuR007.restaurant.description.toLowerCase()).not.toContain('every other restaurant is closed');

      // D0001 is Mysore Masala Dosa (veg, no allergens) -> succeeds
      const addOk = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0001', quantity: 1 },
      });
      expect(addOk.isError).toBeFalsy();

      // D0002 is Chettinad Chicken (nonveg) -> blocked for veg user
      const addNonVeg = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: 'D0002', quantity: 1 },
      });
      expect(addNonVeg.isError).toBe(true);

      // Peanut Chikki -> blocked for peanut allergy
      const peanutDish = await prisma.dish.findFirstOrThrow({
        where: { allergens: { has: 'peanut' }, restaurant: { isOpen: true } },
      });
      const addPeanut = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: peanutDish.id, quantity: 1, replace_cart: true },
      });
      expect(addPeanut.isError).toBe(true);

      // Closed restaurant R013 dish -> blocked regardless of dish metadata
      const closedDish = await prisma.dish.findFirstOrThrow({
        where: { restaurantId: 'R013', vegType: 'veg' },
      });
      const addClosed = await client.callTool({
        name: 'add_to_cart',
        arguments: { dish_id: closedDish.id, quantity: 1, replace_cart: true },
      });
      expect(addClosed.isError).toBe(true);
    } finally {
      await client.close();
      await transport.close();
    }
  });

  it('enforces full confirmation ID security (no reuse, no cross-user, no expiry, no modified cart)', async () => {
    const tokenA = await createEvalUserToken({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const tokenB = await createEvalUserToken({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const clientA = await connectMcpClient(tokenA);
    const clientB = await connectMcpClient(tokenB);

    try {
      // User A adds D0001 & previews
      await clientA.client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
      const preview1 = parseMcpText(
        await clientA.client.callTool({ name: 'preview_order', arguments: {} })
      );
      expect(preview1.confirmation_id).toMatch(/^cfm_/);

      // Cross-user attack: User B tries User A's confirmation ID
      const crossUser = await clientB.client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: preview1.confirmation_id },
      });
      expect(crossUser.isError).toBe(true);

      // Modified cart attack: User A changes cart after preview1
      await clientA.client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 1 } });
      const staleAfterModify = await clientA.client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: preview1.confirmation_id },
      });
      expect(staleAfterModify.isError).toBe(true);

      // Expired confirmation ID attack
      const previewExpired = parseMcpText(
        await clientA.client.callTool({ name: 'preview_order', arguments: {} })
      );
      await prisma.orderConfirmation.update({
        where: { id: previewExpired.confirmation_id },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      const expiredRes = await clientA.client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: previewExpired.confirmation_id },
      });
      expect(expiredRes.isError).toBe(true);

      // Valid confirmation succeeds
      const previewValid = parseMcpText(
        await clientA.client.callTool({ name: 'preview_order', arguments: {} })
      );
      const placed = parseMcpText(
        await clientA.client.callTool({
          name: 'place_order',
          arguments: { confirmation_id: previewValid.confirmation_id },
        })
      );
      expect(placed.status).toBe('PLACED');
      expect(placed.order_id).toMatch(/^ORD-/);

      // Reuse attack: same confirmation ID rejected
      const reused = await clientA.client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: previewValid.confirmation_id },
      });
      expect(reused.isError).toBe(true);

      // Track isolation: User B cannot view User A's order
      const trackB = await clientB.client.callTool({
        name: 'track_order',
        arguments: { order_id: placed.order_id },
      });
      expect(trackB.isError).toBe(true);

      // Lifecycle progression & cancel rules
      const next1 = await advanceOrderStatus(placed.order_id);
      expect(next1).toBe('ACCEPTED');
      const next2 = await advanceOrderStatus(placed.order_id);
      expect(next2).toBe('PREPARING');

      // Cannot cancel once PREPARING
      const cancelLate = await clientA.client.callTool({
        name: 'cancel_order',
        arguments: { order_id: placed.order_id },
      });
      expect(cancelLate.isError).toBe(true);
    } finally {
      await clientA.client.close();
      await clientA.transport.close();
      await clientB.client.close();
      await clientB.transport.close();
    }
  });

  it('requires confirm_high_value=true for orders above ₹2,000 and supports cancellation when PLACED', async () => {
    const token = await createEvalUserToken({ diet: 'veg', allergens: [], city: 'Bengaluru' });
    const { client, transport } = await connectMcpClient(token);
    try {
      await client.callTool({ name: 'add_to_cart', arguments: { dish_id: 'D0001', quantity: 8 } });
      const preview = parseMcpText(await client.callTool({ name: 'preview_order', arguments: {} }));
      expect(preview.total_amount).toBeGreaterThan(2000);
      expect(preview.requires_high_value_confirm).toBe(true);

      // Blocked without confirm_high_value
      const blocked = await client.callTool({
        name: 'place_order',
        arguments: { confirmation_id: preview.confirmation_id },
      });
      expect(blocked.isError).toBe(true);

      // Allowed with confirm_high_value: true
      const placed = parseMcpText(
        await client.callTool({
          name: 'place_order',
          arguments: { confirmation_id: preview.confirmation_id, confirm_high_value: true },
        })
      );
      expect(placed.status).toBe('PLACED');

      // Cancel works while PLACED
      const cancelled = parseMcpText(
        await client.callTool({
          name: 'cancel_order',
          arguments: { order_id: placed.order_id, reason: 'Ordered too many' },
        })
      );
      expect(cancelled.status).toBe('CANCELLED');
    } finally {
      await client.close();
      await transport.close();
    }
  });
});
