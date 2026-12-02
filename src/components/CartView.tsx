"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice } from "@shared/pricing";
import { productImageUrl } from "@/lib/images";
import { useCart } from "./CartProvider";

export function CartView({ pausedMessage }: { pausedMessage: string }) {
  const { cart, ready, catalog, setQty, remove } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ready) return <p className="muted">Loading your cart…</p>;

  if (cart.lines.length === 0) {
    return (
      <div className="empty">
        <p>Your cart is empty.</p>
        <Link href="/products" className="btn">
          Continue shopping
        </Link>
      </div>
    );
  }

  async function checkout() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.lines.map((l) => ({ slug: l.product.slug, colour: l.colour.id, size: l.size?.id, quantity: l.quantity })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Something went wrong starting checkout.");
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong starting checkout.");
      setBusy(false);
    }
  }

  return (
    <div className="cart">
      <div>
        {cart.lines.map((line) => (
          <div className="cart__line" key={`${line.product.slug}|${line.colour.id}|${line.size?.id ?? ""}`}>
            <img className="cart__thumb" src={productImageUrl(line.product.image)} alt="" />
            <div>
              <Link href={`/products/${line.product.slug}`} className="cart__name">
                {line.product.name}
              </Link>
              <div className="cart__meta">
                <span className="cart__dot" style={{ backgroundColor: line.colour.hex }} />
                {line.size ? `${line.size.name} · ` : ""}{line.colour.name} · {formatPrice(line.unitCents)}
              </div>
              <div className="cart__actions">
                <div className="qty">
                  <button type="button" aria-label="Decrease quantity" onClick={() => setQty(line.product.slug, line.colour.id, line.size?.id, line.quantity - 1)}>
                    −
                  </button>
                  <span>{line.quantity}</span>
                  <button type="button" aria-label="Increase quantity" onClick={() => setQty(line.product.slug, line.colour.id, line.size?.id, line.quantity + 1)}>
                    +
                  </button>
                </div>
                <button type="button" className="cart__remove" onClick={() => remove(line.product.slug, line.colour.id, line.size?.id)}>
                  Remove
                </button>
              </div>
            </div>
            <div className="cart__total">{formatPrice(line.lineCents)}</div>
          </div>
        ))}
      </div>

      <aside className="summary">
        <h2 style={{ fontSize: "1.2rem" }}>Order summary</h2>
        <div className="summary__row">
          <span>Subtotal</span>
          <span>{formatPrice(cart.subtotalCents)}</span>
        </div>
        <div className="summary__row">
          <span>Shipping (Australia)</span>
          <span>{formatPrice(cart.shippingCents)}</span>
        </div>
        <div className="summary__row summary__row--total">
          <span>Total</span>
          <span>{formatPrice(cart.totalCents)}</span>
        </div>
        {!catalog.acceptingOrders && <p className="notice">{pausedMessage}</p>}
        <button type="button" className="btn btn--block" disabled={busy || !catalog.acceptingOrders} onClick={checkout}>
          {busy ? "Redirecting…" : "Checkout"}
        </button>
        {error && <p className="error">{error}</p>}
        <p className="muted" style={{ fontSize: "0.85rem", marginTop: 14, marginBottom: 0 }}>
          Payment is taken securely on the next page.
        </p>
      </aside>
    </div>
  );
}
