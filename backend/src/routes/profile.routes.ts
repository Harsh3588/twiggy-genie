import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { getUserProfile, updateUserProfile } from '../services/profile.service';

export const profileRouter = Router();

const updateProfileSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  address: z.string().max(240).optional(),
  city: z.string().min(1).max(80).optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.array(z.string().max(40)).max(20).optional(),
  defaultBudget: z.number().int().positive().max(100000).nullable().optional(),
  default_budget: z.number().int().positive().max(100000).nullable().optional(),
});

profileRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const user = await getUserProfile(req.user!.id);
    res.json({ profile: user.profile, email: user.email, userId: user.id });
  } catch (err) {
    next(err);
  }
});

profileRouter.put('/', requireAuth, validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    const { default_budget, defaultBudget, ...rest } = req.body;
    const profile = await updateUserProfile(req.user!.id, {
      ...rest,
      ...(defaultBudget !== undefined
        ? { defaultBudget }
        : default_budget !== undefined
          ? { defaultBudget: default_budget }
          : {}),
    });
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});

profileRouter.patch('/', requireAuth, validateBody(updateProfileSchema), async (req, res, next) => {
  try {
    const { default_budget, defaultBudget, ...rest } = req.body;
    const profile = await updateUserProfile(req.user!.id, {
      ...rest,
      ...(defaultBudget !== undefined
        ? { defaultBudget }
        : default_budget !== undefined
          ? { defaultBudget: default_budget }
          : {}),
    });
    res.json({ profile });
  } catch (err) {
    next(err);
  }
});
