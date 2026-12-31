"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice } from "@shared/pricing";
import { useCart } from "./CartProvider";
import { ProductLine } from "./ProductLine";
import { SubscribeForm } from "./SubscribeForm";

function PickupNotice() {
  const { pickup } = useCart();
  if (pickup.status === "valid") {
    return <p className="notice">Pickup is on for this order: no shipping charge. The pickup details are emailed to you after you pay.</p>;
  }
  if (pickup.status === "invalid") {
    return <p className="notice">{pickup.message} Ask for a new link, or check out with standard shipping.</p>;
  }
  return null;
}

export function CartView({
  pausedMessage,
  continueShoppingHref,
  newsletterEnabled,
}: {
  pausedMessage: string;
  continueShoppingHref: string;
  newsletterEnabled: boolean;
}) {
  const { cart, ready, catalog, pickup, setQty, remove } = useCart();
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!ready) return <p className="muted">Loading your cart…</p>;

  if (cart.lines.length === 0) {
    return (
      <div className="empty">
        <PickupNotice />
        <p>Your cart is empty.</p>
        <Link href={continueShoppingHref} className="btn">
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
          items: cart.lines.map((l) => ({ slug: l.product.slug, colour: l.colour?.id, size: l.size?.id, quantity: l.quantity })),
          pickupToken: pickup.status === "valid" ? pickup.token : undefined,
          ...(newsletterEnabled && marketingOptIn ? { marketingOptIn: true } : {}),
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

  const pickingUp = pickup.status === "valid";
  const shippingCents = pickingUp ? 0 : cart.shippingCents;

  return (
    <div className="cart">
      <div>
        <PickupNotice />
        {cart.lines.map((line) => (
          <ProductLine
            key={`${line.product.slug}|${line.colour?.id}|${line.size?.id ?? ""}`}
            line={line}
            aside={formatPrice(line.lineCents)}
            actions={
              <>
                <div className="qty">
                  <button type="button" aria-label="Decrease quantity" onClick={() => setQty(line.product.slug, line.colour?.id, line.size?.id, line.quantity - 1)}>
                    −
                  </button>
                  <span>{line.quantity}</span>
                  <button type="button" aria-label="Increase quantity" onClick={() => setQty(line.product.slug, line.colour?.id, line.size?.id, line.quantity + 1)}>
                    +
                  </button>
                </div>
                <button type="button" className="cart__remove" onClick={() => remove(line.product.slug, line.colour?.id, line.size?.id)}>
                  Remove
                </button>
              </>
            }
          />
        ))}
      </div>

      <aside className="summary">
        <h2 style={{ fontSize: "1.2rem" }}>Order summary</h2>
        <div className="summary__row">
          <span>Subtotal</span>
          <span>{formatPrice(cart.subtotalCents)}</span>
        </div>
        <div className="summary__row">
          <span>{pickingUp ? "Pickup" : "Shipping (Australia)"}</span>
          <span>{pickingUp ? "Free" : formatPrice(shippingCents)}</span>
        </div>
        <div className="summary__row summary__row--total">
          <span>Total</span>
          <span>{formatPrice(cart.subtotalCents + shippingCents)}</span>
        </div>
        {!catalog.acceptingOrders && (
          <div className="notice notice--paused">
            <p>{pausedMessage}</p>
            {newsletterEnabled && (
              <SubscribeForm
                source="paused"
                variant="compact"
                intro="Join our email list and we’ll let you know when orders reopen, plus occasional new drops (unsubscribe anytime)."
                buttonLabel="Join"
              />
            )}
          </div>
        )}
        {catalog.acceptingOrders && newsletterEnabled && (
          <label className="cart-optin">
            <input type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} />
            <span>Email me about new prints &amp; seasonal drops</span>
          </label>
        )}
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
