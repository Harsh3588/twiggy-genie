import { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma';
import type { AuthenticatedUser } from '../../middleware/auth';
import { Errors } from '../../utils/errors';
import { viewCart } from '../cart.service';
import type { AgentRunResult, ChatTurnMessage, StreamCallbacks } from './ai.provider';
import { createAIProvider } from './gemini.provider';

const aiProvider = createAIProvider();

export function getGenieStatus() {
  return {
    provider: aiProvider.name,
    configured: aiProvider.isConfigured,
  };
}

export async function listConversations(userId: string) {
  return prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
    take: 50,
  });
}

export async function createConversation(userId: string, title = 'New Genie Chat') {
  return prisma.conversation.create({
    data: {
      userId,
      title: title.trim().slice(0, 80) || 'New Genie Chat',
    },
  });
}

export async function getConversationMessages(userId: string, conversationId: string) {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      messages: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!conv || conv.userId !== userId) {
    throw Errors.notFound('Conversation not found', 'CONVERSATION_NOT_FOUND');
  }
  return conv;
}

export async function deleteConversation(userId: string, conversationId: string) {
  const conv = await prisma.conversation.findUnique({ where: { id: conversationId } });
  if (!conv || conv.userId !== userId) {
    throw Errors.notFound('Conversation not found', 'CONVERSATION_NOT_FOUND');
  }
  await prisma.conversation.delete({ where: { id: conversationId } });
  return { deleted: true, id: conversationId };
}

export async function runGenieChatTurn(params: {
  user: AuthenticatedUser;
  conversationId?: string;
  message: string;
  callbacks?: StreamCallbacks;
}): Promise<{
  conversationId: string;
  result: AgentRunResult;
  cart: Awaited<ReturnType<typeof viewCart>>;
}> {
  const userMessage = params.message.trim();
  if (!userMessage) {
    throw Errors.badRequest('Message cannot be empty', 'EMPTY_MESSAGE');
  }

  let conversationId = params.conversationId;
  let history: ChatTurnMessage[] = [];

  if (conversationId) {
    const existing = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { messages: { orderBy: { createdAt: 'asc' }, take: 30 } },
    });
    if (!existing || existing.userId !== params.user.id) {
      throw Errors.notFound('Conversation not found', 'CONVERSATION_NOT_FOUND');
    }
    history = existing.messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));
  } else {
    const autoTitle = userMessage.length > 48 ? `${userMessage.slice(0, 48)}…` : userMessage;
    const created = await createConversation(params.user.id, autoTitle);
    conversationId = created.id;
  }

  // Persist user message before running AI turn.
  await prisma.conversationMessage.create({
    data: {
      conversationId,
      role: 'user',
      content: userMessage,
    },
  });

  const result = await aiProvider.runTurn({
    user: params.user,
    history,
    userMessage,
    callbacks: params.callbacks,
  });

  await prisma.$transaction([
    prisma.conversationMessage.create({
      data: {
        conversationId,
        role: 'assistant',
        content: result.reply,
        toolTraces: result.toolTraces as unknown as Prisma.InputJsonValue,
      },
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    }),
  ]);

  const cart = await viewCart(params.user);
  return { conversationId, result, cart };
}
