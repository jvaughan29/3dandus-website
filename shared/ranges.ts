export type ProductRange = "normal" | "seasonal";

export interface RangePages {
  coreEnabled: boolean;
  seasonalEnabled: boolean;
}

export function isRangeEnabled(ranges: RangePages, type: ProductRange): boolean {
  return type === "normal" ? ranges.coreEnabled : ranges.seasonalEnabled;
}

export function rangeHref(type: ProductRange): string {
  return type === "normal" ? "/core" : "/seasonal";
}

function internalPath(href: string, siteUrl: string): string | null {
  try {
    const base = new URL(siteUrl);
    const url = new URL(href, base);
    if (url.origin !== base.origin) return null;
    return url.pathname.replace(/\/+$/, "") || "/";
  } catch {
    return null;
  }
}

export function rangeForHref(href: string, siteUrl: string): ProductRange | null {
  const path = internalPath(href, siteUrl);
  if (path === "/core" || path === "/products") return "normal";
  if (path === "/seasonal") return "seasonal";
  return null;
}

export function isOldProductsListingHref(href: string, siteUrl: string): boolean {
  return internalPath(href, siteUrl) === "/products";
}

export function isHrefAvailable(href: string, site: { url: string; rangePages: RangePages }): boolean {
  if (isOldProductsListingHref(href, site.url)) return false;
  const type = rangeForHref(href, site.url);
  return type === null || isRangeEnabled(site.rangePages, type);
}

export function rangeNavigationLinks(site: {
  rangePages: RangePages;
  home: { everydayHeading: string; seasonalHeading: string };
}) {
  return [
    ...(site.rangePages.coreEnabled ? [{ label: site.home.everydayHeading, href: rangeHref("normal") }] : []),
    ...(site.rangePages.seasonalEnabled ? [{ label: site.home.seasonalHeading, href: rangeHref("seasonal") }] : []),
  ];
}

export function continueShoppingHref(site: { rangePages: RangePages }): string {
  return site.rangePages.coreEnabled ? rangeHref("normal") : rangeHref("seasonal");
}
