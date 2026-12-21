import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { loginUser, registerUser } from '../services/auth.service';
import { getUserProfile } from '../services/profile.service';

export const authRouter = Router();

const registerSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  address: z.string().max(240).optional(),
  city: z.string().min(1).max(80),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional().default('veg'),
  allergens: z.array(z.string().max(40)).max(20).optional().default([]),
  defaultBudget: z.number().int().positive().max(100000).nullable().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const result = await registerUser(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const result = await loginUser(req.body.email, req.body.password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await getUserProfile(req.user!.id);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});
