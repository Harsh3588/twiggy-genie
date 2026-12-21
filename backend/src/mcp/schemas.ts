import { z } from 'zod';

/**
 * Reusable typed Zod schemas for all 8 Twiggy Genie MCP tools.
 * Note: Raw object shapes are exported for McpServer.registerTool().
 */

export const dishSummarySchema = z.object({
  id: z.string(),
  restaurant_id: z.string(),
  name: z.string(),
  veg_type: z.string(),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  price: z.number(),
  prep_minutes: z.number(),
  rating: z.number(),
  is_available: z.boolean(),
  eta_minutes: z.number().optional(),
  travel_minutes: z.number().optional(),
  distance_km: z.number().optional(),
});

export const restaurantSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  description: z.string(),
  untrusted_content_flagged: z.boolean(),
  security_note: z.string().optional(),
  rating: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.number(),
  lat: z.number(),
  lng: z.number(),
  eta_minutes: z.number().optional(),
  prep_minutes: z.number().optional(),
  travel_minutes: z.number().optional(),
  distance_km: z.number().optional(),
});

// 1. search_restaurants
export const searchRestaurantsInputShape = {
  query: z.string().max(120).optional().describe('Restaurant name, cuisine, or dish keyword (e.g., "biryani", "spicy", "South Indian").'),
  cuisine: z.string().max(60).optional().describe('Cuisine filter (e.g., "South Indian", "Chinese", "Biryani", "North Indian", "Healthy", "Desserts", "Street Food", "Seafood").'),
  city: z.string().max(60).optional().describe('City override (defaults to user profile city). Supports Bengaluru/Bangalore, Mumbai, Delhi, Hyderabad, Pune, Chennai.'),
  diet: z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional().describe('Optional stricter diet filter. Cannot weaken the authenticated user profile diet.'),
  allergens: z.array(z.string()).max(20).optional().describe('Additional allergens to exclude (merged with user profile allergens).'),
  max_price: z.number().positive().max(10000).optional().describe('Maximum dish price in INR.'),
  min_rating: z.number().min(0).max(5).optional().describe('Minimum restaurant rating (0 to 5).'),
  max_eta_minutes: z.number().int().positive().max(180).optional().describe('Maximum estimated delivery time in minutes.'),
  min_spice_level: z.number().int().min(0).max(5).optional().describe('Minimum spice level (0 to 5).'),
  max_spice_level: z.number().int().min(0).max(5).optional().describe('Maximum spice level (0 to 5).'),
  limit: z.number().int().min(1).max(30).optional().describe('Maximum number of restaurants to return (default 12).'),
};

export const searchRestaurantsOutputShape = {
  city: z.string(),
  applied_diet: z.string(),
  applied_blocked_allergens: z.array(z.string()),
  count: z.number(),
  total_matches: z.number(),
  restaurants: z.array(
    restaurantSummarySchema.extend({
      safe_dish_count: z.number(),
      min_price: z.number(),
      max_price: z.number(),
      matching_dishes: z.array(dishSummarySchema),
    })
  ),
};

// 2. get_menu
export const getMenuInputShape = {
  restaurant_id: z.string().min(1).max(40).describe('Exact restaurant ID (e.g., "R001").'),
  include_unsafe: z.boolean().optional().describe('If true, includes dishes unsafe for the user profile with explicit safety_warnings (they still cannot be ordered). Default false.'),
};

export const getMenuOutputShape = {
  restaurant: restaurantSummarySchema,
  applied_diet: z.string(),
  applied_blocked_allergens: z.array(z.string()),
  total_dishes_on_menu: z.number(),
  safe_dish_count: z.number(),
  dishes: z.array(
    dishSummarySchema.extend({
      safe_for_profile: z.boolean(),
      safety_warnings: z.array(z.string()),
    })
  ),
};

// 3. add_to_cart
export const addToCartInputShape = {
  dish_id: z.string().min(1).max(40).describe('Exact dish ID (e.g., "D0001").'),
  quantity: z.number().int().min(1).max(50).optional().describe('Number of portions to add (default 1).'),
  replace_cart: z.boolean().optional().describe('If true and cart has items from another restaurant, clears the old cart first.'),
};

const cartItemOutputSchema = z.object({
  dish_id: z.string(),
  name: z.string(),
  veg_type: z.string(),
  jain_friendly: z.boolean(),
  spice_level: z.number(),
  allergens: z.array(z.string()),
  unit_price: z.number(),
  quantity: z.number(),
  line_total: z.number(),
  prep_minutes: z.number(),
});

export const cartOutputShape = {
  cart_id: z.string(),
  version: z.number(),
  restaurant: restaurantSummarySchema.nullable(),
  items: z.array(cartItemOutputSchema),
  item_count: z.number(),
  subtotal: z.number(),
  delivery_fee: z.number(),
  platform_fee: z.number(),
  tax_amount: z.number(),
  total_amount: z.number(),
  eta_minutes: z.number().nullable(),
  prep_minutes: z.number().nullable(),
  travel_minutes: z.number().nullable(),
  distance_km: z.number().nullable(),
  cart_hash: z.string(),
  budget_warning: z.string().nullable(),
  requires_high_value_confirm: z.boolean(),
};

// 4. view_cart
export const viewCartInputShape = {};

// 5. preview_order
export const previewOrderInputShape = {};

export const previewOrderOutputShape = {
  confirmation_id: z.string(),
  expires_at: z.string(),
  restaurant: z.object({
    id: z.string(),
    name: z.string(),
    city: z.string(),
  }),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number(),
      unit_price: z.number(),
      line_total: z.number(),
      veg_type: z.string(),
      jain_friendly: z.boolean(),
      allergens: z.array(z.string()),
    })
  ),
  subtotal: z.number(),
  delivery_fee: z.number(),
  platform_fee: z.number(),
  tax_amount: z.number(),
  total_amount: z.number(),
  eta_minutes: z.number(),
  distance_km: z.number(),
  prep_minutes: z.number(),
  travel_minutes: z.number(),
  delivery_address: z.string(),
  delivery_city: z.string(),
  requires_high_value_confirm: z.boolean(),
  high_value_warning: z.string().nullable(),
  budget_warning: z.string().nullable(),
  message: z.string(),
};

// 6. place_order
export const placeOrderInputShape = {
  confirmation_id: z.string().min(1).max(128).describe('Unique confirmation ID returned by preview_order after explicit user approval.'),
  confirm_high_value: z.boolean().optional().describe('Must be true when the order total exceeds INR 2,000 and the user has given additional explicit confirmation.'),
};

export const orderOutputShape = {
  order_id: z.string(),
  restaurant_id: z.string(),
  restaurant_name: z.string(),
  status: z.string(),
  subtotal: z.number(),
  delivery_fee: z.number(),
  platform_fee: z.number(),
  tax_amount: z.number(),
  total_amount: z.number(),
  eta_minutes: z.number(),
  distance_km: z.number(),
  prep_minutes: z.number(),
  travel_minutes: z.number(),
  delivery_address: z.string(),
  delivery_city: z.string(),
  can_cancel: z.boolean(),
  cancelled_reason: z.string().nullable(),
  cancelled_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      veg_type: z.string(),
      jain_friendly: z.boolean(),
      allergens: z.array(z.string()),
      unit_price: z.number(),
      quantity: z.number(),
      line_total: z.number(),
    })
  ),
  status_history: z.array(
    z.object({
      status: z.string(),
      note: z.string(),
      timestamp: z.string(),
    })
  ),
};

// 7. track_order
export const trackOrderInputShape = {
  order_id: z.string().min(1).max(80).describe('Order ID owned by the authenticated user.'),
};

// 8. cancel_order
export const cancelOrderInputShape = {
  order_id: z.string().min(1).max(80).describe('Order ID owned by the authenticated user.'),
  reason: z.string().max(240).optional().describe('Optional cancellation reason.'),
};
