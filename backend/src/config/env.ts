import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:5432/twiggy_genie?schema=public'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(16).default('dev-only-change-me-twiggy-genie-secret-key-2026'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  EVAL_TOKEN_TTL_HOURS: z.coerce.number().positive().default(24),
  CONFIRMATION_TTL_MINUTES: z.coerce.number().positive().default(10),
  HIGH_VALUE_THRESHOLD_INR: z.coerce.number().positive().default(2000),
  ORDER_SIMULATOR_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== 'false' && v !== '0')
    .default('true'),
  ORDER_SIMULATOR_STEP_MS: z.coerce.number().int().positive().default(15000),
  AI_PROVIDER: z.enum(['gemini']).default('gemini'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}

export const env = parsed.data;
