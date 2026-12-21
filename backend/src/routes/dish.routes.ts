import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateQuery } from '../middleware/validate';
import { searchDishes } from '../services/restaurant.service';

export const dishRouter = Router();

const dishSearchSchema = z.object({
  query: z.string().max(120).optional(),
  q: z.string().max(120).optional(),
  restaurant_id: z.string().max(40).optional(),
  city: z.string().max(60).optional(),
  cuisine: z.string().max(60).optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.string().optional(),
  min_spice_level: z.coerce.number().int().min(0).max(5).optional(),
  max_spice_level: z.coerce.number().int().min(0).max(5).optional(),
  max_price: z.coerce.number().positive().optional(),
  min_rating: z.coerce.number().min(0).max(5).optional(),
  max_prep_minutes: z.coerce.number().int().positive().optional(),
  max_eta_minutes: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

dishRouter.get('/', requireAuth, validateQuery(dishSearchSchema), async (req, res, next) => {
  try {
    const q = req.query as unknown as z.infer<typeof dishSearchSchema>;
    const allergens = q.allergens
      ? q.allergens.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;

    const result = await searchDishes(req.user!, {
      query: q.query ?? q.q,
      restaurantId: q.restaurant_id,
      city: q.city,
      cuisine: q.cuisine,
      diet: q.diet,
      allergens,
      minSpiceLevel: q.min_spice_level,
      maxSpiceLevel: q.max_spice_level,
      maxPrice: q.max_price,
      minRating: q.min_rating,
      maxPrepMinutes: q.max_prep_minutes,
      maxEtaMinutes: q.max_eta_minutes,
      limit: q.limit,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});
