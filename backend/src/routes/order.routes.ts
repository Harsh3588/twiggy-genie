import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  cancelOrder,
  listUserOrders,
  placeOrder,
  previewOrder,
  trackOrder,
} from '../services/order.service';

export const orderRouter = Router();

const placeOrderSchema = z.object({
  confirmation_id: z.string().min(1).max(128),
  confirm_high_value: z.boolean().optional().default(false),
});

const cancelOrderSchema = z.object({
  reason: z.string().max(240).optional(),
});

orderRouter.get('/', requireAuth, async (req, res, next) => {
  try {
    const orders = await listUserOrders(req.user!);
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

orderRouter.post('/preview', requireAuth, async (req, res, next) => {
  try {
    const preview = await previewOrder(req.user!);
    res.status(201).json(preview);
  } catch (err) {
    next(err);
  }
});

orderRouter.post('/', requireAuth, validateBody(placeOrderSchema), async (req, res, next) => {
  try {
    const order = await placeOrder(req.user!, req.body.confirmation_id, {
      confirmHighValue: req.body.confirm_high_value,
    });
    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
});

orderRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const order = await trackOrder(req.user!, req.params.id);
    res.json(order);
  } catch (err) {
    next(err);
  }
});

orderRouter.post(
  '/:id/cancel',
  requireAuth,
  validateBody(cancelOrderSchema),
  async (req, res, next) => {
    try {
      const order = await cancelOrder(req.user!, req.params.id, req.body.reason);
      res.json(order);
    } catch (err) {
      next(err);
    }
  }
);
