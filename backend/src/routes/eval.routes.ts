import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validate';
import { createEvalToken } from '../services/auth.service';

export const evalRouter = Router();

const evalTokenSchema = z.object({
  diet: z.preprocess(
    (val) => {
      if (typeof val !== 'string') return val;
      const k = val.trim().toLowerCase().replace(/[\s_-]+/g, '');
      if (k === 'vegetarian' || k === 'veg') return 'veg';
      if (k === 'jain') return 'jain';
      if (k === 'egg' || k === 'eggetarian' || k === 'eggitarian') return 'eggetarian';
      if (k === 'nonveg' || k === 'nonvegetarian') return 'nonveg';
      return val;
    },
    z.enum(['veg', 'jain', 'eggetarian', 'nonveg'])
  ),
  allergens: z.array(z.string().max(40)).max(20).optional().default([]),
  city: z.string().min(1).max(80),
  budget: z.number().int().positive().max(100000).nullable().optional(),
  name: z.string().min(1).max(100).optional(),
  address: z.string().max(240).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

/**
 * CRITICAL REQUIRED EVALUATION ENDPOINT:
 * POST /api/eval/token
 * Creates a fresh isolated evaluation user with the supplied profile
 * and returns { "token": "generated-token" } usable directly as MCP Bearer token.
 */
evalRouter.post('/token', validateBody(evalTokenSchema), async (req, res, next) => {
  try {
    const result = await createEvalToken(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});
