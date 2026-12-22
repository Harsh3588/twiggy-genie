import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { handleMcpHttpRequest } from './mcp/transport';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { authRouter } from './routes/auth.routes';
import { cartRouter } from './routes/cart.routes';
import { dishRouter } from './routes/dish.routes';
import { evalRouter } from './routes/eval.routes';
import { genieRouter } from './routes/genie.routes';
import { healthRouter } from './routes/health.routes';
import { orderRouter } from './routes/order.routes';
import { profileRouter } from './routes/profile.routes';
import { restaurantRouter } from './routes/restaurant.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        const normalizedOrigin = origin.trim().replace(/\/+$/, '');
        if (
          allowedOrigins.includes('*') ||
          allowedOrigins.includes(normalizedOrigin) ||
          env.NODE_ENV === 'development'
        ) {
          return cb(null, true);
        }
        return cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'Mcp-Session-Id', 'Accept'],
      exposedHeaders: ['Mcp-Session-Id'],
    })
  );

  app.use(express.json({ limit: '2mb' }));

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => env.NODE_ENV === 'test' || req.path === '/health',
  });
  app.use(limiter);

  // Health
  app.use('/health', healthRouter);

  // REST Commerce & Auth APIs
  app.use('/api/auth', authRouter);
  app.use('/api/profile', profileRouter);
  app.use('/api/eval', evalRouter);
  app.use('/api/restaurants', restaurantRouter);
  app.use('/api/dishes', dishRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/orders', orderRouter);
  app.use('/api/genie', genieRouter);

  // Remote MCP Streamable HTTP Endpoint (/mcp)
  app.all('/mcp', (req, res, next) => {
    void handleMcpHttpRequest(req, res).catch(next);
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
