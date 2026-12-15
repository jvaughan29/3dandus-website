import { describe, expect, it } from "vitest";
import { priceCart } from "./pricing";
import type { Catalog } from "./schema";

const black = { id: "black", name: "Black", hex: "#000000" };
const catalog: Catalog = {
  acceptingOrders: true,
  products: [
    { slug: "small", name: "Small", priceCents: 2000, sizes: [], shippingCents: 1000, image: "a.svg", colours: [black] },
    { slug: "big", name: "Big", priceCents: 9000, sizes: [], shippingCents: 2500, image: "b.svg", colours: [black] },
    {
      slug: "tree",
      name: "Tree",
      priceCents: 2000,
      sizes: [
        { id: "small", name: "Small", priceCents: 2000 },
        { id: "large", name: "Large", priceCents: 3000 },
      ],
      shippingCents: 1000,
      image: "c.svg",
      colours: [black],
    },
    { slug: "baubles", name: "Baubles", priceCents: 1500, sizes: [], shippingCents: 500, image: "d.svg", colours: [] },
  ],
};

describe("priceCart", () => {
  it("prices a product with no colour options, and rejects a colour for it", () => {
    const ok = priceCart([{ slug: "baubles", quantity: 2 }], catalog);
    expect(ok.invalid).toHaveLength(0);
    expect(ok.lines[0].colour).toBeUndefined();
    expect(ok.subtotalCents).toBe(3000);
    expect(priceCart([{ slug: "baubles", colour: "black", quantity: 1 }], catalog).invalid).toHaveLength(1);
    expect(priceCart([{ slug: "small", quantity: 1 }], catalog).invalid).toHaveLength(1);
  });

  it("merges duplicate lines and uses the highest shipping rate", () => {
    const cart = priceCart(
      [
        { slug: "small", colour: "black", quantity: 1 },
        { slug: "small", colour: "black", quantity: 2 },
        { slug: "big", colour: "black", quantity: 1 },
      ],
      catalog,
    );
    expect(cart.lines).toHaveLength(2);
    expect(cart.subtotalCents).toBe(3 * 2000 + 9000);
    expect(cart.shippingCents).toBe(2500);
    expect(cart.totalCents).toBe(15000 + 2500);
  });

  it("reports unknown products and colours", () => {
    const cart = priceCart(
      [
        { slug: "nope", colour: "black", quantity: 1 },
        { slug: "small", colour: "pink", quantity: 1 },
      ],
      catalog,
    );
    expect(cart.invalid).toHaveLength(2);
    expect(cart.lines).toHaveLength(0);
    expect(cart.totalCents).toBe(0);
  });

  it("prices by size, defaults to the first size and keeps sizes on separate lines", () => {
    const cart = priceCart(
      [
        { slug: "tree", colour: "black", quantity: 1 },
        { slug: "tree", colour: "black", size: "small", quantity: 1 },
        { slug: "tree", colour: "black", size: "large", quantity: 2 },
      ],
      catalog,
    );
    expect(cart.lines).toHaveLength(2);
    expect(cart.subtotalCents).toBe(2 * 2000 + 2 * 3000);
  });

  it("rejects unknown sizes, and sizes on unsized products", () => {
    const cart = priceCart(
      [
        { slug: "tree", colour: "black", size: "huge", quantity: 1 },
        { slug: "small", colour: "black", size: "large", quantity: 1 },
      ],
      catalog,
    );
    expect(cart.invalid).toHaveLength(2);
    expect(cart.lines).toHaveLength(0);
  });
});
