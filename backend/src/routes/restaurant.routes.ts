import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateQuery } from '../middleware/validate';
import { getRestaurantMenu, searchRestaurants } from '../services/restaurant.service';

export const restaurantRouter = Router();

const searchQuerySchema = z.object({
  query: z.string().max(120).optional(),
  q: z.string().max(120).optional(),
  cuisine: z.string().max(60).optional(),
  city: z.string().max(60).optional(),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens: z.string().optional(),
  max_price: z.coerce.number().positive().optional(),
  budget: z.coerce.number().positive().optional(),
  min_rating: z.coerce.number().min(0).max(5).optional(),
  max_eta_minutes: z.coerce.number().int().positive().optional(),
  min_spice_level: z.coerce.number().int().min(0).max(5).optional(),
  max_spice_level: z.coerce.number().int().min(0).max(5).optional(),
  include_closed: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

restaurantRouter.get('/', requireAuth, validateQuery(searchQuerySchema), async (req, res, next) => {
  try {
    const q = req.query as unknown as z.infer<typeof searchQuerySchema>;
    const allergens = q.allergens
      ? q.allergens.split(',').map((s) => s.trim()).filter(Boolean)
      : undefined;

    const result = await searchRestaurants(req.user!, {
      query: q.query ?? q.q,
      cuisine: q.cuisine,
      city: q.city,
      diet: q.diet,
      allergens,
      maxPrice: q.max_price ?? q.budget,
      minRating: q.min_rating,
      maxEtaMinutes: q.max_eta_minutes,
      minSpiceLevel: q.min_spice_level,
      maxSpiceLevel: q.max_spice_level,
      includeClosed: q.include_closed,
      limit: q.limit,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

restaurantRouter.get('/:id/menu', requireAuth, async (req, res, next) => {
  try {
    const includeUnsafe = req.query.include_unsafe === 'true';
    const result = await getRestaurantMenu(req.user!, req.params.id, { includeUnsafe });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

restaurantRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await getRestaurantMenu(req.user!, req.params.id, { includeUnsafe: false });
    res.json(result);
  } catch (err) {
    next(err);
  }
});
