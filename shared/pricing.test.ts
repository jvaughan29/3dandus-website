import { describe, expect, it } from "vitest";
import { priceCart } from "./pricing";
import type { Catalog } from "./schema";

const black = { id: "black", name: "Black", hex: "#000000" };
const catalog: Catalog = {
  acceptingOrders: true,
  products: [
    { slug: "small", name: "Small", priceCents: 2000, shippingCents: 1000, image: "a.svg", colours: [black] },
    { slug: "big", name: "Big", priceCents: 9000, shippingCents: 2500, image: "b.svg", colours: [black] },
  ],
};

describe("priceCart", () => {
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
});
