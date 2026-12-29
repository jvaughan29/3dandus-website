import { describe, expect, it } from "vitest";
import { continueShoppingHref, isHrefAvailable, isOldProductsListingHref, rangeForHref, rangeNavigationLinks } from "./ranges";

const siteUrl = "https://3dandus.com.au";

describe("range helpers", () => {
  it("recognises internal range paths and legacy /products listing", () => {
    expect(rangeForHref("/core", siteUrl)).toBe("normal");
    expect(rangeForHref("/core/", siteUrl)).toBe("normal");
    expect(rangeForHref("https://3dandus.com.au/core?x=1", siteUrl)).toBe("normal");
    expect(rangeForHref("/products", siteUrl)).toBe("normal");
    expect(rangeForHref("https://3dandus.com.au/products/", siteUrl)).toBe("normal");
    expect(rangeForHref("/products/folio", siteUrl)).toBeNull();
    expect(rangeForHref("/seasonal", siteUrl)).toBe("seasonal");
    expect(rangeForHref("https://example.com/core", siteUrl)).toBeNull();

    expect(isOldProductsListingHref("/products", siteUrl)).toBe(true);
    expect(isOldProductsListingHref("https://3dandus.com.au/products/", siteUrl)).toBe(true);
    expect(isOldProductsListingHref("/products/folio", siteUrl)).toBe(false);
    expect(isOldProductsListingHref("/core", siteUrl)).toBe(false);
  });

  it("checks href availability against enabled ranges", () => {
    const coreOnly = { url: siteUrl, rangePages: { coreEnabled: true, seasonalEnabled: false } };
    expect(isHrefAvailable("/core", coreOnly)).toBe(true);
    expect(isHrefAvailable("/seasonal", coreOnly)).toBe(false);
    expect(isHrefAvailable("/products", coreOnly)).toBe(false);
    expect(isHrefAvailable("/about", coreOnly)).toBe(true);
    expect(isHrefAvailable("https://example.com/seasonal", coreOnly)).toBe(true);
  });

  it("builds navigation and continue-shopping links from enabled ranges", () => {
    const headings = { everydayHeading: "Core", seasonalHeading: "Seasonal" };
    expect(rangeNavigationLinks({ rangePages: { coreEnabled: true, seasonalEnabled: true }, home: headings })).toEqual([
      { label: "Core", href: "/core" },
      { label: "Seasonal", href: "/seasonal" },
    ]);
    expect(rangeNavigationLinks({ rangePages: { coreEnabled: false, seasonalEnabled: true }, home: headings })).toEqual([
      { label: "Seasonal", href: "/seasonal" },
    ]);
    expect(continueShoppingHref({ rangePages: { coreEnabled: true, seasonalEnabled: true } })).toBe("/core");
    expect(continueShoppingHref({ rangePages: { coreEnabled: false, seasonalEnabled: true } })).toBe("/seasonal");
  });
});
