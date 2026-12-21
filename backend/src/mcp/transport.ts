import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { logger } from '../config/logger';
import { authenticateBearerToken, extractBearerToken } from '../middleware/auth';
import { createTwiggyMcpServer } from './server';

/**
 * Remote MCP Streamable HTTP endpoint handler mounted at /mcp.
 * Runs in stateless mode so every request is independently authenticated via
 * Authorization: Bearer <token> and strictly isolated to that user's data.
 */
export async function handleMcpHttpRequest(req: Request, res: Response): Promise<void> {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: Missing Authorization: Bearer <token> header.',
      },
      id: null,
    });
    return;
  }

  const user = await authenticateBearerToken(token);
  if (!user) {
    res.status(401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: 'Unauthorized: Invalid or expired bearer token.',
      },
      id: null,
    });
    return;
  }

  // Only POST carries JSON-RPC commands in stateless Streamable HTTP mode.
  if (req.method !== 'POST') {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed. Use POST for stateless MCP Streamable HTTP requests.',
      },
      id: null,
    });
    return;
  }

  const server = createTwiggyMcpServer(user);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    logger.error('MCP request error', {
      userId: user.id,
      error: err instanceof Error ? err.message : String(err),
    });
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal MCP server error',
        },
        id: null,
      });
    }
  }
}
