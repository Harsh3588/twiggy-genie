import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { disconnectPrisma } from './db/prisma';
import { startOrderSimulator, stopOrderSimulator } from './services/simulator.service';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info('Twiggy Genie backend started', {
    port: env.PORT,
    env: env.NODE_ENV,
    mcpEndpoint: `http://localhost:${env.PORT}/mcp`,
    aiConfigured: Boolean(env.GEMINI_API_KEY && !env.GEMINI_API_KEY.startsWith('your-')),
  });
  startOrderSimulator();
});

async function shutdown(signal: string) {
  logger.info('Shutting down gracefully', { signal });
  stopOrderSimulator();
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
