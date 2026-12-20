import type { SiteConfig } from "./schema";

interface WithImages {
  images: { key: string; thumbKey: string | null }[];
}

/** Every image key the site's content points at. */
export function collectMediaKeys(site: SiteConfig, products: WithImages[]): Set<string> {
  const keys = new Set([site.hero.image, site.home.storyImage, site.about.storyImage]);
  for (const p of products) {
    for (const img of p.images) {
      keys.add(img.key);
      if (img.thumbKey) keys.add(img.thumbKey);
    }
  }
  return keys;
}
