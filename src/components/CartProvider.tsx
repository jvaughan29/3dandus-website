"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { priceCart, type PricedCart } from "@shared/pricing";
import { MAX_QTY_PER_LINE, type CartItem, type Catalog } from "@shared/schema";

const STORAGE_KEY = "cart:v1";
const PICKUP_KEY = "pickup:v1";

export type PickupState = { status: "none" } | { status: "valid"; token: string } | { status: "invalid"; message: string };

type Action =
  | { type: "load"; items: CartItem[] }
  | { type: "add"; item: CartItem }
  | { type: "setQty"; slug: string; colour?: string; size?: string; quantity: number }
  | { type: "remove"; slug: string; colour?: string; size?: string }
  | { type: "clear" };

const same = (a: CartItem, slug: string, colour: string | undefined, size?: string) =>
  a.slug === slug && a.colour === colour && (a.size ?? "") === (size ?? "");

function reducer(items: CartItem[], action: Action): CartItem[] {
  switch (action.type) {
    case "load":
      return action.items;
    case "add": {
      const existing = items.find((i) => same(i, action.item.slug, action.item.colour, action.item.size));
      if (!existing) return [...items, action.item];
      return items.map((i) =>
        i === existing ? { ...i, quantity: Math.min(MAX_QTY_PER_LINE, i.quantity + action.item.quantity) } : i,
      );
    }
    case "setQty":
      return items
        .map((i) => (same(i, action.slug, action.colour, action.size) ? { ...i, quantity: Math.min(MAX_QTY_PER_LINE, action.quantity) } : i))
        .filter((i) => i.quantity > 0);
    case "remove":
      return items.filter((i) => !same(i, action.slug, action.colour, action.size));
    case "clear":
      return [];
  }
}

interface CartContextValue {
  catalog: Catalog;
  ready: boolean;
  count: number;
  cart: PricedCart;
  pickup: PickupState;
  add: (item: CartItem) => void;
  setQty: (slug: string, colour: string | undefined, size: string | undefined, quantity: number) => void;
  remove: (slug: string, colour: string | undefined, size?: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ catalog, children }: { catalog: Catalog; children: React.ReactNode }) {
  const [items, dispatch] = useReducer(reducer, []);
  const [ready, setReady] = useState(false);
  const [pickup, setPickup] = useState<PickupState>({ status: "none" });

  useEffect(() => {
    let token: string | null = null;
    try {
      const url = new URL(location.href);
      const fromLink = url.searchParams.get("pickup");
      if (fromLink) {
        localStorage.setItem(PICKUP_KEY, fromLink);
        url.searchParams.delete("pickup");
        history.replaceState(history.state, "", url);
      }
      token = localStorage.getItem(PICKUP_KEY);
    } catch {}
    if (!token) return;
    const controller = new AbortController();
    fetch(`/api/pickup/${encodeURIComponent(token)}`, { signal: controller.signal })
      .then(async (res) => {
        if (res.ok) return setPickup({ status: "valid", token });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        try {
          localStorage.removeItem(PICKUP_KEY);
        } catch {}
        setPickup({ status: "invalid", message: body.error ?? "This pickup link isn't valid." });
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(stored)) {
        // Carts saved before sizes existed: give sized products their default (first) size.
        const items = (stored as CartItem[]).map((i) => {
          const sizes = catalog.products.find((p) => p.slug === i.slug)?.sizes ?? [];
          return sizes.length && !i.size ? { ...i, size: sizes[0].id } : i;
        });
        dispatch({ type: "load", items });
      }
    } catch {
      /* ignore corrupt storage */
    }
    setReady(true);
  }, [catalog]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* storage unavailable */
    }
  }, [items, ready]);

  const add = useCallback((item: CartItem) => dispatch({ type: "add", item }), []);
  const setQty = useCallback((slug: string, colour: string | undefined, size: string | undefined, quantity: number) => dispatch({ type: "setQty", slug, colour, size, quantity }), []);
  const remove = useCallback((slug: string, colour: string | undefined, size?: string) => dispatch({ type: "remove", slug, colour, size }), []);
  const clear = useCallback(() => {
    dispatch({ type: "clear" });
    setPickup({ status: "none" });
    try {
      localStorage.removeItem(PICKUP_KEY);
    } catch {}
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const cart = priceCart(items, catalog);
    return {
      catalog,
      ready,
      count: cart.lines.reduce((n, l) => n + l.quantity, 0),
      cart,
      pickup,
      add,
      setQty,
      remove,
      clear,
    };
  }, [items, catalog, ready, pickup, add, setQty, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
