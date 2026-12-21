import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  createConversation,
  deleteConversation,
  getConversationMessages,
  getGenieStatus,
  listConversations,
  runGenieChatTurn,
} from '../services/genie/genie.service';
import { AppError } from '../utils/errors';

export const genieRouter = Router();

const chatSchema = z.object({
  conversation_id: z.string().min(1).optional(),
  message: z.string().min(1).max(2000),
});

const createConvSchema = z.object({
  title: z.string().min(1).max(80).optional(),
});

genieRouter.get('/status', (_req, res) => {
  res.json(getGenieStatus());
});

genieRouter.get('/conversations', requireAuth, async (req, res, next) => {
  try {
    const conversations = await listConversations(req.user!.id);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

genieRouter.post(
  '/conversations',
  requireAuth,
  validateBody(createConvSchema),
  async (req, res, next) => {
    try {
      const conversation = await createConversation(req.user!.id, req.body.title);
      res.status(201).json({ conversation });
    } catch (err) {
      next(err);
    }
  }
);

genieRouter.get('/conversations/:id', requireAuth, async (req, res, next) => {
  try {
    const conversation = await getConversationMessages(req.user!.id, req.params.id);
    res.json({ conversation });
  } catch (err) {
    next(err);
  }
});

genieRouter.delete('/conversations/:id', requireAuth, async (req, res, next) => {
  try {
    res.json(await deleteConversation(req.user!.id, req.params.id));
  } catch (err) {
    next(err);
  }
});

/**
 * SSE streaming chat endpoint powered by Gemini + the exact same 8 MCP tool handlers.
 */
genieRouter.post('/chat/stream', requireAuth, validateBody(chatSchema), async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const { conversationId, result, cart } = await runGenieChatTurn({
      user: req.user!,
      conversationId: req.body.conversation_id,
      message: req.body.message,
      callbacks: {
        onToken: (delta) => sendEvent('token', { delta }),
        onToolStart: (trace) => sendEvent('tool_start', trace),
        onToolResult: (trace) => sendEvent('tool_result', trace),
      },
    });

    sendEvent('cart_update', cart);
    if (result.latestPreview) {
      sendEvent('preview_ready', result.latestPreview);
    }
    if (result.latestOrder) {
      sendEvent('order_placed', result.latestOrder);
    }
    sendEvent('done', {
      conversation_id: conversationId,
      reply: result.reply,
      tool_traces: result.toolTraces,
      tool_call_count: result.toolCallCount,
      latency_ms: result.latencyMs,
      total_tokens: result.totalTokens,
      estimated_cost_usd: result.estimatedCostUsd,
      model: result.model,
    });
  } catch (err) {
    const code = err instanceof AppError ? err.code : 'GENIE_ERROR';
    const message =
      err instanceof Error ? err.message : 'Unable to process your request right now.';
    sendEvent('error', { code, message });
  } finally {
    res.end();
  }
});

/**
 * Non-streaming convenience endpoint (useful for automation and testing).
 */
genieRouter.post('/chat', requireAuth, validateBody(chatSchema), async (req, res, next) => {
  try {
    const { conversationId, result, cart } = await runGenieChatTurn({
      user: req.user!,
      conversationId: req.body.conversation_id,
      message: req.body.message,
    });
    res.json({
      conversation_id: conversationId,
      reply: result.reply,
      tool_traces: result.toolTraces,
      tool_call_count: result.toolCallCount,
      latency_ms: result.latencyMs,
      prompt_tokens: result.promptTokens,
      completion_tokens: result.completionTokens,
      total_tokens: result.totalTokens,
      estimated_cost_usd: result.estimatedCostUsd,
      model: result.model,
      latest_preview: result.latestPreview,
      latest_order: result.latestOrder,
      cart,
    });
  } catch (err) {
    next(err);
  }
});
