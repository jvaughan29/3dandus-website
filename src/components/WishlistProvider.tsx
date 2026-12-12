"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { priceCart, type PricedLine } from "@shared/pricing";
import type { CartItem } from "@shared/schema";
import { useCart } from "./CartProvider";

const STORAGE_KEY = "wishlist:v1";

/** A saved product variant (quantity is always 1, so it can be priced and moved to the cart as-is). */
const sameItem = (a: CartItem, b: CartItem) => a.slug === b.slug && a.colour === b.colour && (a.size ?? "") === (b.size ?? "");

interface WishlistContextValue {
  ready: boolean;
  count: number;
  lines: PricedLine[];
  has: (item: CartItem) => boolean;
  toggle: (item: CartItem) => void;
  remove: (item: CartItem) => void;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const { catalog } = useCart();
  const [items, setItems] = useState<CartItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      if (Array.isArray(stored)) setItems(stored);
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

  const has = useCallback((item: CartItem) => items.some((i) => sameItem(i, item)), [items]);
  const remove = useCallback((item: CartItem) => setItems((cur) => cur.filter((i) => !sameItem(i, item))), []);
  const toggle = useCallback(
    (item: CartItem) =>
      setItems((cur) => (cur.some((i) => sameItem(i, item)) ? cur.filter((i) => !sameItem(i, item)) : [...cur, { ...item, quantity: 1 }])),
    [],
  );

  const value = useMemo<WishlistContextValue>(() => {
    // Price each entry on its own (quantity 1) so duplicates never merge; drops variants no longer in the catalog.
    const lines = items.flatMap((i) => priceCart([{ ...i, quantity: 1 }], catalog).lines);
    return { ready, count: lines.length, lines, has, toggle, remove };
  }, [items, catalog, ready, has, toggle, remove]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error("useWishlist must be used inside <WishlistProvider>");
  return ctx;
}
