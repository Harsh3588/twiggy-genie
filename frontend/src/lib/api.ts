import type {
  CartView,
  ChatMessage,
  ConversationSummary,
  DietPreference,
  Dish,
  Order,
  OrderPreview,
  Restaurant,
  ToolTrace,
  User,
  UserProfile,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const TOKEN_KEY = 'twiggy_genie_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const err = json?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'REQUEST_FAILED',
      err?.message ?? `Request failed (${res.status})`,
      err?.details
    );
  }

  return json as T;
}

export const api = {
  // Auth
  register: (payload: {
    name: string;
    email: string;
    password: string;
    city: string;
    address?: string;
    diet: DietPreference;
    allergens: string[];
    defaultBudget?: number | null;
  }) => request<{ token: string; user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  // Profile
  getProfile: () => request<{ profile: UserProfile; email: string; userId: string }>('/api/profile'),
  updateProfile: (payload: Partial<UserProfile>) =>
    request<{ profile: UserProfile }>('/api/profile', { method: 'PATCH', body: JSON.stringify(payload) }),

  // Restaurants & Menus
  searchRestaurants: (params: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') sp.set(k, String(v));
    });
    return request<{ restaurants: Restaurant[]; count: number; total_matches: number }>(
      `/api/restaurants?${sp.toString()}`
    );
  },

  getMenu: (restaurantId: string, includeUnsafe = false) =>
    request<{ restaurant: Restaurant; dishes: Dish[]; safe_dish_count: number; total_dishes_on_menu: number }>(
      `/api/restaurants/${encodeURIComponent(restaurantId)}/menu?include_unsafe=${includeUnsafe}`
    ),

  // Cart
  getCart: () => request<CartView>('/api/cart'),
  addToCart: (dishId: string, quantity = 1, replaceCart = false) =>
    request<CartView>('/api/cart/items', {
      method: 'POST',
      body: JSON.stringify({ dish_id: dishId, quantity, replace_cart: replaceCart }),
    }),
  updateCartItem: (dishId: string, quantity: number) =>
    request<CartView>(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    }),
  removeCartItem: (dishId: string) =>
    request<CartView>(`/api/cart/items/${encodeURIComponent(dishId)}`, { method: 'DELETE' }),
  clearCart: () => request<CartView>('/api/cart', { method: 'DELETE' }),

  // Orders
  previewOrder: () => request<OrderPreview>('/api/orders/preview', { method: 'POST' }),
  placeOrder: (confirmationId: string, confirmHighValue = false) =>
    request<Order>('/api/orders', {
      method: 'POST',
      body: JSON.stringify({
        confirmation_id: confirmationId,
        confirm_high_value: confirmHighValue,
      }),
    }),
  listOrders: () => request<{ orders: Order[] }>('/api/orders'),
  getOrder: (orderId: string) => request<Order>(`/api/orders/${encodeURIComponent(orderId)}`),
  cancelOrder: (orderId: string, reason?: string) =>
    request<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Genie AI
  genieStatus: () => request<{ provider: string; configured: boolean }>('/api/genie/status'),
  listConversations: () => request<{ conversations: ConversationSummary[] }>('/api/genie/conversations'),
  getConversation: (id: string) =>
    request<{
      conversation: {
        id: string;
        title: string;
        messages: ChatMessage[];
      };
    }>(`/api/genie/conversations/${encodeURIComponent(id)}`),
  deleteConversation: (id: string) =>
    request<{ deleted: boolean }>(`/api/genie/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  async streamGenieChat(
    payload: { conversation_id?: string; message: string },
    handlers: {
      onToken: (delta: string) => void;
      onToolStart: (trace: ToolTrace) => void;
      onToolResult: (trace: ToolTrace) => void;
      onCartUpdate: (cart: CartView) => void;
      onPreviewReady: (preview: OrderPreview) => void;
      onOrderPlaced: (order: Order) => void;
      onDone: (meta: { conversation_id: string; reply: string; tool_traces: ToolTrace[] }) => void;
      onError: (err: { code: string; message: string }) => void;
    }
  ): Promise<void> {
    const token = getStoredToken();
    const res = await fetch(`${API_BASE}/api/genie/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok || !res.body) {
      handlers.onError({ code: 'STREAM_ERROR', message: `Failed to connect (${res.status})` });
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';

      for (const frame of frames) {
        const lines = frame.split('\n');
        let eventName = 'message';
        let dataStr = '';
        for (const line of lines) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
        }
        if (!dataStr) continue;
        try {
          const parsed = JSON.parse(dataStr);
          switch (eventName) {
            case 'token':
              handlers.onToken(parsed.delta ?? '');
              break;
            case 'tool_start':
              handlers.onToolStart(parsed);
              break;
            case 'tool_result':
              handlers.onToolResult(parsed);
              break;
            case 'cart_update':
              handlers.onCartUpdate(parsed);
              break;
            case 'preview_ready':
              handlers.onPreviewReady(parsed);
              break;
            case 'order_placed':
              handlers.onOrderPlaced(parsed);
              break;
            case 'done':
              handlers.onDone(parsed);
              break;
            case 'error':
              handlers.onError(parsed);
              break;
          }
        } catch {
          // Ignore malformed keep-alive chunk
        }
      }
    }
  },
};
