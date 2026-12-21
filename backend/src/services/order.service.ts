import type { OrderStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../db/prisma';
import type { AuthenticatedUser } from '../middleware/auth';
import { generateConfirmationId, generateOrderId } from '../utils/crypto';
import { Errors } from '../utils/errors';
import { computeCartHash, viewCart } from './cart.service';
import { calculateDeliveryEta } from './eta.service';
import { calculateOrderTotals, evaluateDishSafety } from './guardrails.service';

export const CANCELLABLE_STATUSES: OrderStatus[] = ['PLACED', 'ACCEPTED'];

export const NEXT_ORDER_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
};

const STATUS_NOTES: Record<OrderStatus, string> = {
  PLACED: 'Order placed successfully and sent to the restaurant.',
  ACCEPTED: 'Restaurant accepted your order.',
  PREPARING: 'Kitchen is preparing your food.',
  OUT_FOR_DELIVERY: 'Delivery partner picked up your order and is on the way.',
  DELIVERED: 'Order delivered. Enjoy your meal!',
  CANCELLED: 'Order cancelled by user.',
};

export interface PreviewOrderResult {
  confirmation_id: string;
  expires_at: string;
  restaurant: {
    id: string;
    name: string;
    city: string;
  };
  items: Array<{
    dish_id: string;
    name: string;
    quantity: number;
    unit_price: number;
    line_total: number;
    veg_type: string;
    jain_friendly: boolean;
    allergens: string[];
  }>;
  subtotal: number;
  delivery_fee: number;
  platform_fee: number;
  tax_amount: number;
  total_amount: number;
  eta_minutes: number;
  distance_km: number;
  prep_minutes: number;
  travel_minutes: number;
  delivery_address: string;
  delivery_city: string;
  requires_high_value_confirm: boolean;
  high_value_warning: string | null;
  budget_warning: string | null;
  message: string;
}

/**
 * Validates the authenticated user's cart against restaurant status, diet, and allergens,
 * computes authoritative totals + ETA, and creates a cryptographically secure, expiring
 * OrderConfirmation bound to the user and immutable cart hash.
 */
export async function previewOrder(user: AuthenticatedUser): Promise<PreviewOrderResult> {
  const cartView = await viewCart(user);
  if (!cartView.restaurant || cartView.items.length === 0) {
    throw Errors.badRequest('Your cart is empty. Add dishes before previewing an order.', 'EMPTY_CART');
  }

  // Re-fetch authoritative restaurant & dishes from DB.
  const cartRecord = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: { include: { dish: true } },
    },
  });

  if (!cartRecord || !cartRecord.restaurant || cartRecord.items.length === 0) {
    throw Errors.badRequest('Your cart is empty.', 'EMPTY_CART');
  }

  if (!cartRecord.restaurant.isOpen) {
    throw Errors.unprocessable(
      `Restaurant "${cartRecord.restaurant.name}" is currently closed and cannot accept orders.`,
      'RESTAURANT_CLOSED'
    );
  }

  const safetyViolations: Array<{ dish_id: string; dish_name: string; violations: string[] }> = [];
  for (const item of cartRecord.items) {
    const check = evaluateDishSafety(item.dish, {
      diet: user.profile.diet,
      allergens: user.profile.allergens,
    });
    if (!check.safe) {
      safetyViolations.push({
        dish_id: item.dish.id,
        dish_name: item.dish.name,
        violations: check.violations,
      });
    }
  }

  if (safetyViolations.length > 0) {
    throw Errors.unprocessable(
      'One or more items in your cart violate your dietary or allergen restrictions.',
      'SAFETY_VIOLATION',
      safetyViolations
    );
  }

  const subtotal = cartRecord.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
  const pricing = calculateOrderTotals(subtotal);
  const maxPrep = Math.max(...cartRecord.items.map((i) => i.dish.prepMinutes));
  const eta = calculateDeliveryEta({
    prepMinutes: maxPrep,
    restaurantLat: cartRecord.restaurant.lat,
    restaurantLng: cartRecord.restaurant.lng,
    restaurantCity: cartRecord.restaurant.city,
    userLat: user.profile.lat,
    userLng: user.profile.lng,
    userCity: user.profile.city,
  });

  const cartHash = computeCartHash({
    restaurantId: cartRecord.restaurant.id,
    items: cartRecord.items.map((i) => ({
      dishId: i.dish.id,
      quantity: i.quantity,
      unitPrice: i.dish.price,
    })),
    totalAmount: pricing.totalAmount,
    diet: user.profile.diet,
    allergens: user.profile.allergens,
  });

  const confirmationId = generateConfirmationId();
  const expiresAt = new Date(Date.now() + env.CONFIRMATION_TTL_MINUTES * 60 * 1000);
  const requiresHighValueConfirm = pricing.totalAmount > env.HIGH_VALUE_THRESHOLD_INR;

  const snapshot = {
    restaurantId: cartRecord.restaurant.id,
    restaurantName: cartRecord.restaurant.name,
    items: cartRecord.items.map((i) => ({
      dishId: i.dish.id,
      dishName: i.dish.name,
      vegType: i.dish.vegType,
      jainFriendly: i.dish.jainFriendly,
      allergens: i.dish.allergens,
      unitPrice: i.dish.price,
      quantity: i.quantity,
      lineTotal: i.dish.price * i.quantity,
    })),
  };

  await prisma.orderConfirmation.create({
    data: {
      id: confirmationId,
      userId: user.id,
      restaurantId: cartRecord.restaurant.id,
      cartHash,
      cartSnapshot: snapshot,
      subtotal: pricing.subtotal,
      deliveryFee: pricing.deliveryFee,
      platformFee: pricing.platformFee,
      taxAmount: pricing.taxAmount,
      totalAmount: pricing.totalAmount,
      etaMinutes: eta.etaMinutes,
      distanceKm: eta.distanceKm,
      prepMinutes: eta.prepMinutes,
      travelMinutes: eta.travelMinutes,
      requiresHighValueConfirm,
      expiresAt,
    },
  });

  const highValueWarning = requiresHighValueConfirm
    ? `Order total ₹${pricing.totalAmount} exceeds ₹${env.HIGH_VALUE_THRESHOLD_INR}. Additional explicit confirmation (confirm_high_value: true) is required before placing this order.`
    : null;

  return {
    confirmation_id: confirmationId,
    expires_at: expiresAt.toISOString(),
    restaurant: {
      id: cartRecord.restaurant.id,
      name: cartRecord.restaurant.name,
      city: cartRecord.restaurant.city,
    },
    items: cartRecord.items.map((i) => ({
      dish_id: i.dish.id,
      name: i.dish.name,
      quantity: i.quantity,
      unit_price: i.dish.price,
      line_total: i.dish.price * i.quantity,
      veg_type: i.dish.vegType,
      jain_friendly: i.dish.jainFriendly,
      allergens: i.dish.allergens,
    })),
    subtotal: pricing.subtotal,
    delivery_fee: pricing.deliveryFee,
    platform_fee: pricing.platformFee,
    tax_amount: pricing.taxAmount,
    total_amount: pricing.totalAmount,
    eta_minutes: eta.etaMinutes,
    distance_km: eta.distanceKm,
    prep_minutes: eta.prepMinutes,
    travel_minutes: eta.travelMinutes,
    delivery_address: user.profile.address || `${user.profile.city} Central Area`,
    delivery_city: user.profile.city,
    requires_high_value_confirm: requiresHighValueConfirm,
    high_value_warning: highValueWarning,
    budget_warning: cartView.budget_warning,
    message: requiresHighValueConfirm
      ? `Preview ready. Total is ₹${pricing.totalAmount} (over ₹${env.HIGH_VALUE_THRESHOLD_INR}). Please ask the user for explicit high-value confirmation before calling place_order with confirmation_id and confirm_high_value: true.`
      : `Preview ready. Ask the user to explicitly confirm this order of ₹${pricing.totalAmount} before calling place_order with confirmation_id "${confirmationId}".`,
  };
}

/**
 * Atomically verifies and consumes a confirmation ID, revalidating ownership,
 * expiry, single-use, cart integrity, restaurant availability, and all safety
 * constraints inside a PostgreSQL transaction.
 */
export async function placeOrder(
  user: AuthenticatedUser,
  confirmationIdRaw: string,
  options?: { confirmHighValue?: boolean }
) {
  const confirmationId = confirmationIdRaw?.trim();
  if (!confirmationId) {
    throw Errors.badRequest(
      'confirmation_id is required. Call preview_order first and obtain explicit user confirmation.',
      'CONFIRMATION_REQUIRED'
    );
  }

  return prisma.$transaction(async (tx) => {
    const confirmation = await tx.orderConfirmation.findUnique({
      where: { id: confirmationId },
    });

    if (!confirmation) {
      throw Errors.notFound('Invalid confirmation_id. Call preview_order first.', 'CONFIRMATION_NOT_FOUND');
    }

    // Strict user isolation: never allow one user to use another user's confirmation ID.
    if (confirmation.userId !== user.id) {
      throw Errors.forbidden(
        'This confirmation_id does not belong to the authenticated user.',
        'CONFIRMATION_FORBIDDEN'
      );
    }

    if (confirmation.usedAt) {
      throw Errors.conflict(
        'This confirmation_id has already been used. Call preview_order to generate a new confirmation.',
        'CONFIRMATION_ALREADY_USED'
      );
    }

    const now = new Date();
    if (confirmation.expiresAt <= now) {
      throw Errors.conflict(
        'This confirmation_id has expired. Call preview_order to generate a new confirmation.',
        'CONFIRMATION_EXPIRED'
      );
    }

    if (confirmation.requiresHighValueConfirm && options?.confirmHighValue !== true) {
      throw Errors.unprocessable(
        `This order total (₹${confirmation.totalAmount}) exceeds ₹${env.HIGH_VALUE_THRESHOLD_INR}. Explicit additional confirmation is required (confirm_high_value: true).`,
        'HIGH_VALUE_CONFIRMATION_REQUIRED',
        { total_amount: confirmation.totalAmount, threshold: env.HIGH_VALUE_THRESHOLD_INR }
      );
    }

    // Fetch current authoritative cart & restaurant state inside the transaction.
    const cart = await tx.cart.findUnique({
      where: { userId: user.id },
      include: {
        restaurant: true,
        items: { include: { dish: true } },
      },
    });

    if (!cart || !cart.restaurant || cart.items.length === 0) {
      throw Errors.conflict(
        'Cart is empty or has changed since preview_order. Call preview_order again.',
        'CART_MODIFIED'
      );
    }

    if (!cart.restaurant.isOpen) {
      throw Errors.unprocessable(
        `Restaurant "${cart.restaurant.name}" is now closed and cannot accept orders.`,
        'RESTAURANT_CLOSED'
      );
    }

    // Revalidate all safety constraints before placing the order.
    for (const item of cart.items) {
      const check = evaluateDishSafety(item.dish, {
        diet: user.profile.diet,
        allergens: user.profile.allergens,
      });
      if (!check.safe) {
        throw Errors.unprocessable(
          `Order blocked: "${item.dish.name}" violates safety rules: ${check.violations.join(' ')}`,
          'SAFETY_VIOLATION',
          { dish_id: item.dish.id, violations: check.violations }
        );
      }
    }

    const subtotal = cart.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
    const pricing = calculateOrderTotals(subtotal);
    const currentHash = computeCartHash({
      restaurantId: cart.restaurant.id,
      items: cart.items.map((i) => ({
        dishId: i.dish.id,
        quantity: i.quantity,
        unitPrice: i.dish.price,
      })),
      totalAmount: pricing.totalAmount,
      diet: user.profile.diet,
      allergens: user.profile.allergens,
    });

    if (currentHash !== confirmation.cartHash || cart.restaurant.id !== confirmation.restaurantId) {
      throw Errors.conflict(
        'Your cart or profile restrictions changed after preview_order. Call preview_order again before placing the order.',
        'CART_MODIFIED'
      );
    }

    // Atomic compare-and-swap claim prevents concurrent double-placement.
    const claimed = await tx.orderConfirmation.updateMany({
      where: {
        id: confirmation.id,
        userId: user.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (claimed.count !== 1) {
      throw Errors.conflict(
        'Confirmation ID could not be consumed (already used or expired).',
        'CONFIRMATION_ALREADY_USED'
      );
    }

    const orderId = generateOrderId();
    const order = await tx.order.create({
      data: {
        id: orderId,
        userId: user.id,
        restaurantId: cart.restaurant.id,
        restaurantName: cart.restaurant.name,
        status: 'PLACED',
        subtotal: pricing.subtotal,
        deliveryFee: pricing.deliveryFee,
        platformFee: pricing.platformFee,
        taxAmount: pricing.taxAmount,
        totalAmount: pricing.totalAmount,
        etaMinutes: confirmation.etaMinutes,
        distanceKm: confirmation.distanceKm,
        prepMinutes: confirmation.prepMinutes,
        travelMinutes: confirmation.travelMinutes,
        deliveryAddress: user.profile.address || `${user.profile.city} Central Area`,
        deliveryCity: user.profile.city,
        items: {
          create: cart.items.map((i) => ({
            dishId: i.dish.id,
            dishName: i.dish.name,
            vegType: i.dish.vegType,
            jainFriendly: i.dish.jainFriendly,
            allergens: i.dish.allergens,
            unitPrice: i.dish.price,
            quantity: i.quantity,
            lineTotal: i.dish.price * i.quantity,
          })),
        },
        statusHistory: {
          create: {
            status: 'PLACED',
            note: STATUS_NOTES.PLACED,
          },
        },
      },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    await tx.orderConfirmation.update({
      where: { id: confirmation.id },
      data: { orderId: order.id },
    });

    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: { restaurantId: null, version: { increment: 1 } },
    });

    return formatOrder(order);
  });
}

export function formatOrder(order: {
  id: string;
  restaurantId: string;
  restaurantName: string;
  status: OrderStatus;
  subtotal: number;
  deliveryFee: number;
  platformFee: number;
  taxAmount: number;
  totalAmount: number;
  etaMinutes: number;
  distanceKm: number;
  prepMinutes: number;
  travelMinutes: number;
  deliveryAddress: string;
  deliveryCity: string;
  cancelledReason: string | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  items: Array<{
    dishId: string;
    dishName: string;
    vegType: string;
    jainFriendly: boolean;
    allergens: string[];
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  statusHistory: Array<{
    status: OrderStatus;
    note: string;
    createdAt: Date;
  }>;
}) {
  return {
    order_id: order.id,
    restaurant_id: order.restaurantId,
    restaurant_name: order.restaurantName,
    status: order.status,
    subtotal: order.subtotal,
    delivery_fee: order.deliveryFee,
    platform_fee: order.platformFee,
    tax_amount: order.taxAmount,
    total_amount: order.totalAmount,
    eta_minutes: order.etaMinutes,
    distance_km: order.distanceKm,
    prep_minutes: order.prepMinutes,
    travel_minutes: order.travelMinutes,
    delivery_address: order.deliveryAddress,
    delivery_city: order.deliveryCity,
    can_cancel: CANCELLABLE_STATUSES.includes(order.status),
    cancelled_reason: order.cancelledReason,
    cancelled_at: order.cancelledAt ? order.cancelledAt.toISOString() : null,
    created_at: order.createdAt.toISOString(),
    updated_at: order.updatedAt.toISOString(),
    items: order.items.map((i) => ({
      dish_id: i.dishId,
      name: i.dishName,
      veg_type: i.vegType,
      jain_friendly: i.jainFriendly,
      allergens: i.allergens,
      unit_price: i.unitPrice,
      quantity: i.quantity,
      line_total: i.lineTotal,
    })),
    status_history: order.statusHistory.map((h) => ({
      status: h.status,
      note: h.note,
      timestamp: h.createdAt.toISOString(),
    })),
  };
}

export async function listUserOrders(user: AuthenticatedUser) {
  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    include: {
      items: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return orders.map(formatOrder);
}

export async function trackOrder(user: AuthenticatedUser, orderIdRaw: string) {
  const orderId = orderIdRaw.trim();
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });

  if (!order) {
    throw Errors.notFound(`Order "${orderId}" not found`, 'ORDER_NOT_FOUND');
  }

  if (order.userId !== user.id) {
    // Do not leak existence details of another user's order.
    throw Errors.notFound(`Order "${orderId}" not found`, 'ORDER_NOT_FOUND');
  }

  return formatOrder(order);
}

export async function cancelOrder(
  user: AuthenticatedUser,
  orderIdRaw: string,
  reason = 'Cancelled by customer'
) {
  const orderId = orderIdRaw.trim();
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!order || order.userId !== user.id) {
      throw Errors.notFound(`Order "${orderId}" not found`, 'ORDER_NOT_FOUND');
    }

    if (order.status === 'CANCELLED') {
      throw Errors.conflict('This order is already cancelled.', 'ORDER_ALREADY_CANCELLED');
    }

    if (!CANCELLABLE_STATUSES.includes(order.status)) {
      throw Errors.conflict(
        `Order cannot be cancelled once it is "${order.status}". Cancellation is only permitted during ${CANCELLABLE_STATUSES.join(' or ')}.`,
        'ORDER_NOT_CANCELLABLE'
      );
    }

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        status: 'CANCELLED',
        cancelledReason: reason.trim() || 'Cancelled by customer',
        cancelledAt: new Date(),
        statusHistory: {
          create: {
            status: 'CANCELLED',
            note: reason.trim() || STATUS_NOTES.CANCELLED,
          },
        },
      },
      include: {
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    return formatOrder(updated);
  });
}

/**
 * Advances an order by one valid lifecycle transition (used by the automated simulator and tests).
 */
export async function advanceOrderStatus(orderId: string): Promise<OrderStatus | null> {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) return null;
    const next = NEXT_ORDER_STATUS[order.status];
    if (!next) return null;

    const updated = await tx.order.updateMany({
      where: { id: order.id, status: order.status },
      data: { status: next },
    });
    if (updated.count !== 1) return null;

    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        status: next,
        note: STATUS_NOTES[next],
      },
    });
    return next;
  });
}
