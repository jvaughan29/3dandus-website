"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { priceCart, type PricedCart } from "@shared/pricing";
import { MAX_QTY_PER_LINE, type CartItem, type Catalog } from "@shared/schema";

const STORAGE_KEY = "cart:v1";

type Action =
  | { type: "load"; items: CartItem[] }
  | { type: "add"; item: CartItem }
  | { type: "setQty"; slug: string; colour: string; quantity: number }
  | { type: "remove"; slug: string; colour: string }
  | { type: "clear" };

const same = (a: CartItem, slug: string, colour: string) => a.slug === slug && a.colour === colour;

function reducer(items: CartItem[], action: Action): CartItem[] {
  switch (action.type) {
    case "load":
      return action.items;
    case "add": {
      const existing = items.find((i) => same(i, action.item.slug, action.item.colour));
      if (!existing) return [...items, action.item];
      return items.map((i) =>
        i === existing ? { ...i, quantity: Math.min(MAX_QTY_PER_LINE, i.quantity + action.item.quantity) } : i,
      );
    }
    case "setQty":
      return items
        .map((i) => (same(i, action.slug, action.colour) ? { ...i, quantity: Math.min(MAX_QTY_PER_LINE, action.quantity) } : i))
        .filter((i) => i.quantity > 0);
    case "remove":
      return items.filter((i) => !same(i, action.slug, action.colour));
    case "clear":
      return [];
  }
}

interface CartContextValue {
  catalog: Catalog;
  ready: boolean;
  count: number;
  cart: PricedCart;
  add: (item: CartItem) => void;
  setQty: (slug: string, colour: string, quantity: number) => void;
  remove: (slug: string, colour: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ catalog, children }: { catalog: Catalog; children: React.ReactNode }) {
  const [items, dispatch] = useReducer(reducer, []);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(stored)) dispatch({ type: "load", items: stored });
    } catch {
      /* ignore corrupt storage */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* storage unavailable */
    }
  }, [items, ready]);

  const add = useCallback((item: CartItem) => dispatch({ type: "add", item }), []);
  const setQty = useCallback((slug: string, colour: string, quantity: number) => dispatch({ type: "setQty", slug, colour, quantity }), []);
  const remove = useCallback((slug: string, colour: string) => dispatch({ type: "remove", slug, colour }), []);
  const clear = useCallback(() => dispatch({ type: "clear" }), []);

  const value = useMemo<CartContextValue>(() => {
    const cart = priceCart(items, catalog);
    return {
      catalog,
      ready,
      count: cart.lines.reduce((n, l) => n + l.quantity, 0),
      cart,
      add,
      setQty,
      remove,
      clear,
    };
  }, [items, catalog, ready, add, setQty, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
