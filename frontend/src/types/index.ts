export type DietPreference = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

export interface UserProfile {
  id: string;
  userId: string;
  name: string;
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  diet: DietPreference;
  allergens: string[];
  defaultBudget: number | null;
}

export interface User {
  id: string;
  email: string;
  isEvalUser: boolean;
  profile: UserProfile;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  untrusted_content_flagged: boolean;
  security_note?: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  eta_minutes?: number;
  prep_minutes?: number;
  travel_minutes?: number;
  distance_km?: number;
  safe_dish_count?: number;
  min_price?: number;
  max_price?: number;
  matching_dishes?: Dish[];
}

export interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: 'veg' | 'egg' | 'nonveg';
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  is_available: boolean;
  eta_minutes?: number;
  safe_for_profile?: boolean;
  safety_warnings?: string[];
}

export interface CartItem {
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
}

export interface CartView {
  cart_id: string;
  version: number;
  restaurant: Restaurant | null;
  items: CartItem[];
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

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  restaurant: { id: string; name: string; city: string };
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

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

export interface Order {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: OrderStatus;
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
  can_cancel: boolean;
  cancelled_reason: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
  items: Array<{
    dish_id: string;
    name: string;
    veg_type: string;
    jain_friendly: boolean;
    allergens: string[];
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  status_history: Array<{
    status: OrderStatus;
    note: string;
    timestamp: string;
  }>;
}

export interface ToolTrace {
  id: string;
  tool: string;
  label: string;
  status: 'running' | 'completed' | 'error';
  durationMs?: number;
  summary?: string;
  errorCode?: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  _count: { messages: number };
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolTraces?: ToolTrace[];
  createdAt?: string;
}
