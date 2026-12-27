import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import type { Cart } from "../types";
import { useAuth } from "./AuthContext";

interface CartContextValue {
  cart: Cart | null;
  loading: boolean;
  refreshCart: () => Promise<void>;
  setCart: (cart: Cart | null) => void;
  addItem: (dishId: string, quantity?: number, replaceRestaurant?: boolean) => Promise<Cart>;
  updateItem: (dishId: string, quantity: number) => Promise<Cart>;
  removeItem: (dishId: string) => Promise<Cart>;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!user) {
      setCart(null);
      return;
    }
    setLoading(true);
    try {
      const data = await api.getCart();
      setCart(data);
    } catch {
      // keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart]);

  const addItem = useCallback(
    async (dishId: string, quantity = 1, replaceRestaurant = false) => {
      const updated = await api.addToCart(dishId, quantity, replaceRestaurant);
      setCart(updated);
      return updated;
    },
    []
  );

  const updateItem = useCallback(async (dishId: string, quantity: number) => {
    const updated = await api.updateCartItem(dishId, quantity);
    setCart(updated);
    return updated;
  }, []);

  const removeItem = useCallback(async (dishId: string) => {
    const updated = await api.removeCartItem(dishId);
    setCart(updated);
    return updated;
  }, []);

  const clearCart = useCallback(async () => {
    const updated = await api.clearCart();
    setCart(updated);
  }, []);

  return (
    <CartContext.Provider
      value={{ cart, loading, refreshCart, setCart, addItem, updateItem, removeItem, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
