"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { loadCart, saveCart, type CartState } from "../lib/session";

interface CartContextValue {
  cart: CartState;
  totalCount: number;
  getItem: (id: string) => { quantity: number; notes: string } | undefined;
  add: (id: string) => void;
  setQuantity: (id: string, quantity: number) => void;
  setNotes: (id: string, notes: string) => void;
  remove: (id: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({
  token,
  children,
}: {
  token: string;
  children: React.ReactNode;
}) {
  const [cart, setCart] = useState<CartState>({});

  // Hydrate from sessionStorage once we know the token (client-only).
  useEffect(() => {
    setCart(loadCart(token));
  }, [token]);

  // Persist on every change.
  useEffect(() => {
    saveCart(token, cart);
  }, [token, cart]);

  const setQuantity = useCallback((id: string, quantity: number) => {
    setCart((prev) => {
      const next = { ...prev };
      if (quantity <= 0) {
        delete next[id];
      } else {
        next[id] = { quantity, notes: prev[id]?.notes ?? "" };
      }
      return next;
    });
  }, []);

  const add = useCallback((id: string) => {
    setCart((prev) => ({
      ...prev,
      [id]: { quantity: (prev[id]?.quantity ?? 0) + 1, notes: prev[id]?.notes ?? "" },
    }));
  }, []);

  const setNotes = useCallback((id: string, notes: string) => {
    setCart((prev) => {
      if (!prev[id]) return prev;
      return { ...prev, [id]: { quantity: prev[id]!.quantity, notes } };
    });
  }, []);

  const remove = useCallback((id: string) => {
    setCart((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const clear = useCallback(() => setCart({}), []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      totalCount: Object.values(cart).reduce((sum, i) => sum + i.quantity, 0),
      getItem: (id) => cart[id],
      add,
      setQuantity,
      setNotes,
      remove,
      clear,
    }),
    [cart, add, setQuantity, setNotes, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within a CartProvider");
  return ctx;
}
