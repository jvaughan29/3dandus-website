import { isHrefAvailable, rangeNavigationLinks } from "@shared/ranges";
import type { SiteConfig } from "@shared/schema";

export function headerNavigation(site: SiteConfig) {
  return [
    { label: "Home", href: "/" },
    ...rangeNavigationLinks(site),
    ...site.nav.filter((link) => isHrefAvailable(link.href, site)),
  ];
}

export function footerShopLinks(site: SiteConfig) {
  return [...rangeNavigationLinks(site), ...site.nav.filter((link) => isHrefAvailable(link.href, site))];
}
