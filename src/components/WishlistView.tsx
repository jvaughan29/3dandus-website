"use client";

import Link from "next/link";
import { useCart } from "./CartProvider";
import { ProductLine } from "./ProductLine";
import { useWishlist } from "./WishlistProvider";

export function WishlistView({ continueShoppingHref }: { continueShoppingHref: string }) {
  const { lines, ready, remove } = useWishlist();
  const { add, catalog } = useCart();

  if (!ready) return <p className="muted">Loading your wishlist…</p>;

  if (lines.length === 0) {
    return (
      <div className="empty">
        <p>Your wishlist is empty.</p>
        <Link href={continueShoppingHref} className="btn">
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div>
      {lines.map((line) => {
        const item = { slug: line.product.slug, colour: line.colour?.id, size: line.size?.id, quantity: 1 };
        return (
          <ProductLine
            key={`${item.slug}|${item.colour}|${item.size ?? ""}`}
            line={line}
            aside={
              <button
                type="button"
                className="btn btn--sm"
                disabled={!catalog.acceptingOrders}
                onClick={() => {
                  add(item);
                  remove(item);
                }}
              >
                Move to cart
              </button>
            }
            actions={
              <button type="button" className="cart__remove" onClick={() => remove(item)}>
                Remove
              </button>
            }
          />
        );
      })}
    </div>
  );
}
