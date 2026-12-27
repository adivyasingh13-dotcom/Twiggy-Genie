import type {
  Address,
  Cart,
  CatalogMeta,
  Dish,
  GenieChatResponse,
  Order,
  OrderPreview,
  Restaurant,
  User,
} from "../types";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const TOKEN_KEY = "twiggy_genie_token";

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (resp.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  const ct = resp.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    data = await resp.json();
  } else {
    data = await resp.text();
  }

  if (!resp.ok) {
    const obj = data as {
      detail?: string | Array<{ msg?: string }> | { message?: string; code?: string };
      message?: string;
    } | null;
    let message = `Request failed (${resp.status})`;
    let code: string | undefined;
    if (obj?.detail) {
      if (typeof obj.detail === "string") {
        message = obj.detail;
      } else if (Array.isArray(obj.detail)) {
        const msgs = obj.detail.map((d) => d?.msg).filter(Boolean);
        if (msgs.length > 0) message = msgs.join(" ");
      } else if (typeof obj.detail === "object") {
        message = obj.detail.message ?? message;
        code = obj.detail.code;
      }
    } else if (obj?.message) {
      message = obj.message;
    }
    throw new ApiError(message, resp.status, code);
  }

  return data as T;
}

export const api = {
  health: () =>
    request<{
      status: string;
      restaurants_seeded: number;
      dishes_seeded: number;
      agent_mode: string;
      mcp_endpoint: string;
    }>("/api/health"),

  meta: () => request<CatalogMeta>("/api/meta"),

  register: (payload: {
    email: string;
    password: string;
    name: string;
    city: string;
    diet: string;
    allergens: string[];
    default_budget: number;
  }) =>
    request<{ token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  me: () => request<User>("/api/auth/me"),

  updateProfile: (payload: {
    name?: string;
    city?: string;
    diet?: string;
    allergens?: string[];
    default_budget?: number;
  }) =>
    request<User>("/api/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listAddresses: () => request<Address[]>("/api/addresses"),

  createAddress: (payload: {
    label: string;
    line1: string;
    city: string;
    is_default?: boolean;
  }) =>
    request<Address>("/api/addresses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateAddress: (
    id: number,
    payload: { label?: string; line1?: string; city?: string; is_default?: boolean }
  ) =>
    request<Address>(`/api/addresses/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteAddress: (id: number) =>
    request<void>(`/api/addresses/${id}`, { method: "DELETE" }),

  searchRestaurants: (params: Record<string, string | number | boolean | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== false) {
        sp.set(k, String(v));
      }
    });
    return request<{
      count: number;
      city: string | null;
      note?: string;
      restaurants: Restaurant[];
    }>(`/api/restaurants?${sp.toString()}`);
  },

  getRestaurantMenu: (id: string, params: Record<string, string | number | boolean | undefined> = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== false) {
        sp.set(k, String(v));
      }
    });
    const qs = sp.toString();
    return request<{
      restaurant: Restaurant;
      dish_count: number;
      total_menu_size: number;
      dishes: Dish[];
    }>(`/api/restaurants/${id}/menu${qs ? `?${qs}` : ""}`);
  },

  getCart: (addressId?: number) =>
    request<Cart>(`/api/cart${addressId ? `?address_id=${addressId}` : ""}`),

  addToCart: (dish_id: string, quantity = 1, replaceRestaurant = false) =>
    request<Cart>(`/api/cart/items${replaceRestaurant ? "?replace_restaurant=true" : ""}`, {
      method: "POST",
      body: JSON.stringify({ dish_id, quantity }),
    }),

  updateCartItem: (dishId: string, quantity: number) =>
    request<Cart>(`/api/cart/items/${dishId}`, {
      method: "PUT",
      body: JSON.stringify({ quantity }),
    }),

  removeCartItem: (dishId: string) =>
    request<Cart>(`/api/cart/items/${dishId}`, { method: "DELETE" }),

  clearCart: () => request<Cart>("/api/cart", { method: "DELETE" }),

  previewOrder: (address_id?: number) =>
    request<OrderPreview>("/api/orders/preview", {
      method: "POST",
      body: JSON.stringify({ address_id: address_id ?? null }),
    }),

  placeOrder: (confirmation_id: string, high_value_confirmed = false) =>
    request<Order>("/api/orders", {
      method: "POST",
      body: JSON.stringify({ confirmation_id, high_value_confirmed }),
    }),

  listOrders: () => request<Order[]>("/api/orders"),

  trackOrder: (orderId: string) => request<Order>(`/api/orders/${orderId}`),

  cancelOrder: (orderId: string, reason?: string) =>
    request<Order>(`/api/orders/${orderId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),

  genieChat: (message: string, conversation_id?: string | null) =>
    request<GenieChatResponse>("/api/genie/chat", {
      method: "POST",
      body: JSON.stringify({ message, conversation_id: conversation_id ?? null }),
    }),

  listConversations: () =>
    request<Array<{ id: string; title: string; message_count: number; updated_at: string }>>(
      "/api/genie/conversations"
    ),

  getConversation: (id: string) =>
    request<{
      id: string;
      title: string;
      messages: Array<{
        role: "user" | "assistant";
        content: string;
        mode?: string;
        tool_calls?: GenieChatResponse["tool_calls"];
        warnings?: string[];
        preview?: OrderPreview | null;
        active_order?: Order | null;
        suggestions?: Dish[];
        timestamp?: string;
      }>;
    }>(`/api/genie/conversations/${id}`),
};
