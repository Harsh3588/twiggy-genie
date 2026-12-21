import { env } from '../config/env';
import { logger } from '../config/logger';
import { prisma } from '../db/prisma';
import { advanceOrderStatus } from './order.service';

let timer: NodeJS.Timeout | null = null;
let running = false;

export async function runOrderSimulatorTick(): Promise<number> {
  if (running) return 0;
  running = true;
  let advancedCount = 0;

  try {
    const cutoff = new Date(Date.now() - env.ORDER_SIMULATOR_STEP_MS);
    const activeOrders = await prisma.order.findMany({
      where: {
        status: { in: ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY'] },
        updatedAt: { lte: cutoff },
      },
      select: { id: true, status: true },
      take: 25,
    });

    for (const order of activeOrders) {
      const next = await advanceOrderStatus(order.id);
      if (next) {
        advancedCount++;
        logger.info('Order simulator advanced order', {
          orderId: order.id,
          from: order.status,
          to: next,
        });
      }
    }
  } catch (err) {
    logger.warn('Order simulator tick failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    running = false;
  }

  return advancedCount;
}

export function startOrderSimulator() {
  if (!env.ORDER_SIMULATOR_ENABLED || env.NODE_ENV === 'test') {
    return;
  }
  if (timer) return;
  const intervalMs = Math.max(5000, Math.round(env.ORDER_SIMULATOR_STEP_MS / 2));
  timer = setInterval(() => {
    void runOrderSimulatorTick();
  }, intervalMs);
  timer.unref?.();
  logger.info('Order lifecycle simulator started', {
    stepMs: env.ORDER_SIMULATOR_STEP_MS,
    pollIntervalMs: intervalMs,
  });
}

export function stopOrderSimulator() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
