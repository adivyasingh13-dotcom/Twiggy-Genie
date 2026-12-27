export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";

export interface UserProfile {
  name: string;
  city: string;
  diet: Diet;
  allergens: string[];
  default_budget: number | null;
}

export interface User {
  id: number;
  email: string;
  is_eval: boolean;
  profile: UserProfile;
}

export interface Address {
  id: number;
  label: string;
  line1: string;
  city: string;
  lat: number;
  lng: number;
  is_default: boolean;
  created_at: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  description_is_untrusted_data?: boolean;
  injection_warning?: string | null;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  distance_km: number;
  estimated_eta_minutes: number;
  min_prep_minutes: number;
  avg_dish_price: number | null;
  matching_dish_count?: number;
}

export interface Dish {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_is_open: boolean;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  allergen_note: string;
  price: number;
  prep_minutes: number;
  rating: number;
  estimated_eta_minutes: number;
  distance_km: number;
  safe_for_user: boolean;
  diet_compatible: boolean;
  allergen_conflicts: string[];
}

export interface CartItem {
  id: number;
  dish_id: string;
  dish_name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  allergen_note: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  prep_minutes: number;
}

export interface Cart {
  cart_id: number;
  restaurant_id: string | null;
  restaurant_name: string | null;
  restaurant_is_open: boolean | null;
  item_count: number;
  items: CartItem[];
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number | null;
  distance_km: number | null;
  delivery_address_id?: number | null;
  delivery_address_text: string | null;
  budget: number | null;
  exceeds_budget: boolean;
  requires_high_value_confirmation: boolean;
  warnings: string[];
  cart_snapshot_hash: string | null;
}

export interface OrderPreview {
  confirmation_id: string;
  expires_at: string;
  expires_in_seconds: number;
  requires_high_value_confirmation: boolean;
  high_value_threshold_inr: number;
  message: string;
  cart: Cart;
}

export interface OrderItem {
  dish_id: string;
  dish_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface OrderStatusEvent {
  status: string;
  note: string;
  timestamp: string;
}

export interface Order {
  order_id: string;
  restaurant_id: string;
  restaurant_name: string;
  status: "PLACED" | "ACCEPTED" | "PREPARING" | "OUT_FOR_DELIVERY" | "DELIVERED" | "CANCELLED";
  status_description: string;
  can_cancel: boolean;
  delivery_address_text: string;
  subtotal: number;
  delivery_fee: number;
  taxes: number;
  total: number;
  eta_minutes: number;
  cancellation_reason?: string | null;
  items: OrderItem[];
  status_history: OrderStatusEvent[];
  created_at: string;
  updated_at: string;
}

export interface ToolCallTrace {
  tool: string;
  arguments: Record<string, unknown>;
  ok: boolean;
  summary: string;
  duration_ms: number;
}

export interface GenieChatResponse {
  conversation_id: string;
  reply: string;
  mode: string;
  tool_calls: ToolCallTrace[];
  cart: Cart;
  preview: OrderPreview | null;
  clarification_needed: boolean;
  warnings: string[];
  active_order: Order | null;
  suggestions: Dish[];
  latency_ms: number;
  estimated_cost_usd?: number | null;
}

export interface CatalogMeta {
  cities: string[];
  cuisines: string[];
  allergens: string[];
  diets: Diet[];
  restaurant_count: number;
  dish_count: number;
}
