import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  addToCart,
  clearCart,
  removeFromCart,
  updateCartItemQuantity,
  viewCart,
} from '../services/cart.service';

export const cartRouter = Router();

const addItemSchema = z.object({
  dish_id: z.string().min(1).max(40),
  quantity: z.number().int().min(1).max(50).optional().default(1),
  replace_cart: z.boolean().optional().default(false),
});

const updateItemSchema = z.object({
  quantity: z.number().int().min(0).max(50),
});

cartRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    res.json(await viewCart(req.user!));
  } catch (err) {
    next(err);
  }
});

cartRouter.post('/items', requireAuth, validateBody(addItemSchema), async (req, res, next) => {
  try {
    const result = await addToCart(req.user!, req.body.dish_id, req.body.quantity, {
      replaceCart: req.body.replace_cart,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

cartRouter.patch(
  '/items/:dishId',
  requireAuth,
  validateBody(updateItemSchema),
  async (req, res, next) => {
    try {
      const result = await updateCartItemQuantity(req.user!, req.params.dishId, req.body.quantity);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

cartRouter.delete('/items/:dishId', requireAuth, async (req, res, next) => {
  try {
    const result = await removeFromCart(req.user!, req.params.dishId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

cartRouter.delete('/', requireAuth, async (req, res, next) => {
  try {
    res.json(await clearCart(req.user!));
  } catch (err) {
    next(err);
  }
});
