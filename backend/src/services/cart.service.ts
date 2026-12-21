import crypto from 'crypto';
import { prisma } from '../db/prisma';
import type { AuthenticatedUser } from '../middleware/auth';
import { Errors } from '../utils/errors';
import { calculateDeliveryEta } from './eta.service';
import { calculateOrderTotals, evaluateDishSafety } from './guardrails.service';
import { formatRestaurantPublic } from './restaurant.service';

export interface CartView {
  cart_id: string;
  version: number;
  restaurant: ReturnType<typeof formatRestaurantPublic> | null;
  items: Array<{
    dish_id: string;
    name: string;
    veg_type: string;
    jain_friendly: boolean;
    spice_level: number;
    allergens: string[];
    unit_price: number;
    quantity: number;
    line_total: number;
    prep_minutes: number;
  }>;
  item_count: number;
  subtotal: number;
  delivery_fee: number;
  platform_fee: number;
  tax_amount: number;
  total_amount: number;
  eta_minutes: number | null;
  prep_minutes: number | null;
  travel_minutes: number | null;
  distance_km: number | null;
  cart_hash: string;
  budget_warning: string | null;
  requires_high_value_confirm: boolean;
}

export function computeCartHash(params: {
  restaurantId: string | null;
  items: Array<{ dishId: string; quantity: number; unitPrice: number }>;
  totalAmount: number;
  diet: string;
  allergens: string[];
}): string {
  const canonical = JSON.stringify({
    restaurantId: params.restaurantId,
    items: [...params.items]
      .sort((a, b) => a.dishId.localeCompare(b.dishId))
      .map((i) => ({ d: i.dishId, q: i.quantity, p: i.unitPrice })),
    totalAmount: params.totalAmount,
    diet: params.diet,
    allergens: [...params.allergens].sort(),
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

async function ensureCart(userId: string) {
  let cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { userId, version: 1 } });
  }
  return cart;
}

export async function viewCart(user: AuthenticatedUser): Promise<CartView> {
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: {
        include: { dish: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    const emptyId = cart?.id ?? (await ensureCart(user.id)).id;
    const version = cart?.version ?? 1;
    return {
      cart_id: emptyId,
      version,
      restaurant: null,
      items: [],
      item_count: 0,
      subtotal: 0,
      delivery_fee: 0,
      platform_fee: 0,
      tax_amount: 0,
      total_amount: 0,
      eta_minutes: null,
      prep_minutes: null,
      travel_minutes: null,
      distance_km: null,
      cart_hash: computeCartHash({
        restaurantId: null,
        items: [],
        totalAmount: 0,
        diet: user.profile.diet,
        allergens: user.profile.allergens,
      }),
      budget_warning: null,
      requires_high_value_confirm: false,
    };
  }

  const items = cart.items.map((item) => ({
    dish_id: item.dish.id,
    name: item.dish.name,
    veg_type: item.dish.vegType,
    jain_friendly: item.dish.jainFriendly,
    spice_level: item.dish.spiceLevel,
    allergens: item.dish.allergens,
    unit_price: item.dish.price,
    quantity: item.quantity,
    line_total: item.dish.price * item.quantity,
    prep_minutes: item.dish.prepMinutes,
  }));

  const subtotal = items.reduce((sum, i) => sum + i.line_total, 0);
  const pricing = calculateOrderTotals(subtotal);
  const maxPrep = Math.max(...items.map((i) => i.prep_minutes));
  const eta = calculateDeliveryEta({
    prepMinutes: maxPrep,
    restaurantLat: cart.restaurant.lat,
    restaurantLng: cart.restaurant.lng,
    restaurantCity: cart.restaurant.city,
    userLat: user.profile.lat,
    userLng: user.profile.lng,
    userCity: user.profile.city,
  });

  const cartHash = computeCartHash({
    restaurantId: cart.restaurant.id,
    items: cart.items.map((i) => ({
      dishId: i.dishId,
      quantity: i.quantity,
      unitPrice: i.dish.price,
    })),
    totalAmount: pricing.totalAmount,
    diet: user.profile.diet,
    allergens: user.profile.allergens,
  });

  const budget = user.profile.defaultBudget;
  const budgetWarning =
    typeof budget === 'number' && pricing.totalAmount > budget
      ? `Cart total ₹${pricing.totalAmount} exceeds your saved budget of ₹${budget}.`
      : null;

  return {
    cart_id: cart.id,
    version: cart.version,
    restaurant: formatRestaurantPublic(cart.restaurant, eta),
    items,
    item_count: items.reduce((sum, i) => sum + i.quantity, 0),
    subtotal: pricing.subtotal,
    delivery_fee: pricing.deliveryFee,
    platform_fee: pricing.platformFee,
    tax_amount: pricing.taxAmount,
    total_amount: pricing.totalAmount,
    eta_minutes: eta.etaMinutes,
    prep_minutes: eta.prepMinutes,
    travel_minutes: eta.travelMinutes,
    distance_km: eta.distanceKm,
    cart_hash: cartHash,
    budget_warning: budgetWarning,
    requires_high_value_confirm: pricing.totalAmount > 2000,
  };
}

export async function addToCart(
  user: AuthenticatedUser,
  dishIdRaw: string,
  quantity = 1,
  options?: { replaceCart?: boolean }
): Promise<CartView> {
  const dishId = dishIdRaw.trim();
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
    throw Errors.badRequest('Quantity must be an integer between 1 and 50', 'INVALID_QUANTITY');
  }

  const dish = await prisma.dish.findUnique({
    where: { id: dishId },
    include: { restaurant: true },
  });

  if (!dish) {
    throw Errors.notFound(`Dish "${dishId}" not found`, 'DISH_NOT_FOUND');
  }

  if (!dish.restaurant.isOpen) {
    throw Errors.unprocessable(
      `Restaurant "${dish.restaurant.name}" (${dish.restaurant.id}) is currently closed and cannot accept orders.`,
      'RESTAURANT_CLOSED'
    );
  }

  // Mandatory server-side dietary & allergen guardrail enforcement.
  const safety = evaluateDishSafety(dish, {
    diet: user.profile.diet,
    allergens: user.profile.allergens,
  });

  if (!safety.safe) {
    throw Errors.unprocessable(
      `Cannot add "${dish.name}" to cart: ${safety.violations.join(' ')}`,
      'SAFETY_VIOLATION',
      {
        dish_id: dish.id,
        dish_name: dish.name,
        violations: safety.violations,
        matched_allergens: safety.matchedAllergens,
      }
    );
  }

  await prisma.$transaction(async (tx) => {
    let cart = await tx.cart.findUnique({
      where: { userId: user.id },
      include: { items: true },
    });

    if (!cart) {
      cart = await tx.cart.create({
        data: { userId: user.id, restaurantId: dish.restaurantId, version: 1 },
        include: { items: true },
      });
    }

    if (
      cart.restaurantId &&
      cart.restaurantId !== dish.restaurantId &&
      cart.items.length > 0
    ) {
      if (!options?.replaceCart) {
        throw Errors.conflict(
          'Your cart already contains items from a different restaurant. Clear your cart first or set replace_cart=true.',
          'DIFFERENT_RESTAURANT',
          {
            current_restaurant_id: cart.restaurantId,
            requested_restaurant_id: dish.restaurantId,
          }
        );
      }
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    const existingItem = await tx.cartItem.findUnique({
      where: { cartId_dishId: { cartId: cart.id, dishId: dish.id } },
    });

    if (existingItem) {
      const nextQty = existingItem.quantity + quantity;
      if (nextQty > 50) {
        throw Errors.badRequest('Maximum quantity per dish is 50', 'MAX_QUANTITY_EXCEEDED');
      }
      await tx.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: nextQty },
      });
    } else {
      await tx.cartItem.create({
        data: {
          cartId: cart.id,
          dishId: dish.id,
          quantity,
        },
      });
    }

    await tx.cart.update({
      where: { id: cart.id },
      data: {
        restaurantId: dish.restaurantId,
        version: { increment: 1 },
      },
    });
  });

  return viewCart(user);
}

export async function updateCartItemQuantity(
  user: AuthenticatedUser,
  dishIdRaw: string,
  quantity: number
): Promise<CartView> {
  const dishId = dishIdRaw.trim();
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    throw Errors.badRequest('Quantity must be an integer between 0 and 50', 'INVALID_QUANTITY');
  }

  await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.findUnique({
      where: { userId: user.id },
      include: { items: true },
    });
    if (!cart) {
      throw Errors.notFound('Cart not found', 'CART_NOT_FOUND');
    }

    const existing = await tx.cartItem.findUnique({
      where: { cartId_dishId: { cartId: cart.id, dishId } },
    });
    if (!existing) {
      throw Errors.notFound(`Dish "${dishId}" is not in your cart`, 'CART_ITEM_NOT_FOUND');
    }

    if (quantity === 0) {
      await tx.cartItem.delete({ where: { id: existing.id } });
    } else {
      await tx.cartItem.update({
        where: { id: existing.id },
        data: { quantity },
      });
    }

    const remaining = await tx.cartItem.count({ where: { cartId: cart.id } });
    await tx.cart.update({
      where: { id: cart.id },
      data: {
        restaurantId: remaining === 0 ? null : cart.restaurantId,
        version: { increment: 1 },
      },
    });
  });

  return viewCart(user);
}

export async function removeFromCart(user: AuthenticatedUser, dishIdRaw: string): Promise<CartView> {
  return updateCartItemQuantity(user, dishIdRaw, 0);
}

export async function clearCart(user: AuthenticatedUser): Promise<CartView> {
  const cart = await prisma.cart.findUnique({ where: { userId: user.id } });
  if (cart) {
    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
      prisma.cart.update({
        where: { id: cart.id },
        data: { restaurantId: null, version: { increment: 1 } },
      }),
    ]);
  }
  return viewCart(user);
}
