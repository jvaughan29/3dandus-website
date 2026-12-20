import { describe, expect, it } from "vitest";
import { addressLines, shippingUpdateSchema } from "./orders";

describe("addressLines", () => {
  it("builds display lines from Stripe's shipping details", () => {
    const stored = JSON.stringify({ name: "Sam Smith", address: { line1: "1 High St", line2: null, city: "Carlton", state: "VIC", postal_code: "3053", country: "AU" } });
    expect(addressLines(stored)).toEqual(["Sam Smith", "1 High St", "Carlton VIC 3053", "AU"]);
  });
  it("copes with missing or broken data", () => {
    expect(addressLines(null)).toEqual([]);
    expect(addressLines("null")).toEqual([]);
    expect(addressLines("{oops")).toEqual([]);
  });
});

describe("shippingUpdateSchema", () => {
  it("trims the tracking number and treats blank as none", () => {
    expect(shippingUpdateSchema.parse({ shipped: true, trackingNumber: "  AB123  " }).trackingNumber).toBe("AB123");
    expect(shippingUpdateSchema.parse({ shipped: true, trackingNumber: "   " }).trackingNumber).toBeNull();
    expect(shippingUpdateSchema.parse({ shipped: true }).trackingNumber).toBeNull();
  });
});
