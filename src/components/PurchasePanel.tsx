"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Colour } from "@shared/schema";
import { useCart } from "./CartProvider";

interface Props {
  slug: string;
  colours: Colour[];
}

export function PurchasePanel({ slug, colours }: Props) {
  const { add, catalog } = useCart();
  const [colourId, setColourId] = useState(colours[0].id);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const selected = colours.find((c) => c.id === colourId) ?? colours[0];

  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(false), 4000);
    return () => clearTimeout(t);
  }, [added]);

  return (
    <div>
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
              style={{ backgroundColor: c.hex }}
              onClick={() => setColourId(c.id)}
            />
          ))}
        </div>
      </div>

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
          add({ slug, colour: colourId, quantity });
          setAdded(true);
        }}
      >
        Add to cart
      </button>
      {added && (
        <p role="status" className="muted" style={{ marginTop: 12 }}>
          Added to your cart. <Link href="/cart">View cart</Link>
        </p>
      )}
    </div>
  );
}
