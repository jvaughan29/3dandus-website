import type { CartItem, Catalog, CatalogProduct, Colour, Size } from "./schema";

export interface PricedLine {
  product: CatalogProduct;
  /** Undefined for products with no colour options */
  colour?: Colour;
  /** Set only for products with size options */
  size?: Size;
  quantity: number;
  /** Price of one unit (size price if the product has sizes) */
  unitCents: number;
  lineCents: number;
}

export interface PricedCart {
  lines: PricedLine[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

export const toCents = (dollars: number) => Math.round(dollars * 100);

export const formatPrice = (cents: number) =>
  new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(cents / 100);

/**
 * Prices a cart against the catalog. Lines that reference unknown products,
 * colours or sizes are dropped and reported in `invalid`. Quantities of the
 * same product + colour + size are merged. A product with sizes uses its first
 * size when the item doesn't name one.
 *
 * Shipping is the highest per-product rate in the cart (one parcel, flat rate).
 */
export function priceCart(
  items: CartItem[],
  catalog: Catalog,
): PricedCart & { invalid: CartItem[] } {
  const bySlug = new Map(catalog.products.map((p) => [p.slug, p]));
  const merged = new Map<string, PricedLine>();
  const invalid: CartItem[] = [];

  for (const item of items) {
    const product = bySlug.get(item.slug);
    const colour = product?.colours.find((c) => c.id === item.colour);
    // A product with colour options needs a valid colour; one without must not be given any.
    if (!product || (product.colours.length ? !colour : item.colour)) {
      invalid.push(item);
      continue;
    }
    const size = product.sizes.length ? product.sizes.find((s) => s.id === (item.size ?? product.sizes[0].id)) : undefined;
    if (product.sizes.length ? !size : item.size) {
      invalid.push(item);
      continue;
    }
    const unitCents = size?.priceCents ?? product.priceCents;
    const key = `${product.slug}|${colour?.id ?? ""}|${size?.id ?? ""}`;
    const existing = merged.get(key);
    const quantity = (existing?.quantity ?? 0) + item.quantity;
    merged.set(key, { product, colour, size, quantity, unitCents, lineCents: unitCents * quantity });
  }

  const lines = [...merged.values()];
  const subtotalCents = lines.reduce((sum, l) => sum + l.lineCents, 0);
  const shippingCents = lines.reduce((max, l) => Math.max(max, l.product.shippingCents), 0);
  return { lines, subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents, invalid };
}
