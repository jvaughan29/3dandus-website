"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatPrice } from "@shared/pricing";
import type { Colour, Size } from "@shared/schema";
import { swatchBackground } from "@/lib/swatch";
import { useCart } from "./CartProvider";
import { SubscribeForm } from "./SubscribeForm";
import { useWishlist } from "./WishlistProvider";

interface Props {
  slug: string;
  colours: Colour[];
  sizes: Size[];
  /** Price for products without sizes */
  priceCents: number;
  pausedMessage: string;
  newsletterEnabled: boolean;
}

export function PurchasePanel({ slug, colours, sizes, priceCents, pausedMessage, newsletterEnabled }: Props) {
  const { add, catalog } = useCart();
  const wishlist = useWishlist();
  const [colourId, setColourId] = useState(colours[0]?.id);
  const [sizeId, setSizeId] = useState(sizes[0]?.id);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const selected = colours.find((c) => c.id === colourId) ?? colours[0];  // undefined when the product has no colours
  const size = sizes.find((s) => s.id === sizeId) ?? sizes[0];
  const unitCents = size?.priceCents ?? priceCents;

  const wishItem = { slug, colour: colourId, size: size?.id, quantity: 1 };
  const saved = wishlist.ready && wishlist.has(wishItem);

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 4000);
    return () => clearTimeout(t);
  }, [added]);

  return (
    <div>
      <p className="product__price">{formatPrice(unitCents)}</p>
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
      {sizes.length > 0 && (
        <div className="field">
          <span className="field__label" id="size-label">
            Size: <span>{size.name}</span>
          </span>
          <div className="size-options" role="radiogroup" aria-labelledby="size-label">
            {sizes.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={s.id === size.id}
                className="size-option"
                onClick={() => setSizeId(s.id)}
              >
                {s.name} · {formatPrice(s.priceCents)}
              </button>
            ))}
          </div>
        </div>
      )}

      {selected && (
      <div className="field">
        <span className="field__label" id="colour-label">
          Colour: <span>{selected.name}</span>
        </span>
        <div className="swatches" role="radiogroup" aria-labelledby="colour-label">
          {colours.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={c.id === colourId}
              aria-label={c.name}
              title={c.name}
              className="swatch"
              style={{ background: swatchBackground(c) }}
              onClick={() => setColourId(c.id)}
            />
          ))}
        </div>
      </div>
      )}

      <div className="field">
        <span className="field__label">Quantity</span>
        <div className="qty">
          <button type="button" aria-label="Decrease quantity" onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
            −
          </button>
          <span aria-live="polite">{quantity}</span>
          <button type="button" aria-label="Increase quantity" onClick={() => setQuantity((q) => Math.min(10, q + 1))}>
            +
          </button>
        </div>
      </div>

      <button
        type="button"
        className="btn btn--block"
        disabled={!catalog.acceptingOrders}
        onClick={() => {
          add({ slug, colour: colourId, size: size?.id, quantity });
          setAdded(true);
        }}
      >
        Add to cart
      </button>
      <button type="button" className="btn btn--outline btn--block" style={{ marginTop: 10 }} aria-pressed={saved} onClick={() => wishlist.toggle(wishItem)}>
        {saved ? "♥ Saved to wishlist" : "♡ Add to wishlist"}
      </button>
      {saved && (
        <p role="status" className="muted" style={{ marginTop: 12 }}>
          <Link href="/wishlist">View wishlist</Link>
        </p>
      )}
      {added && (
        <p role="status" className="muted" style={{ marginTop: 12 }}>
          Added to your cart. <Link href="/cart">View cart</Link>
        </p>
      )}
    </div>
  );
}
