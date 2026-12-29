import type { MetadataRoute } from "next";
import { getPages, getProducts, getSite } from "@/lib/content";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const site = getSite();
  const base = site.url.replace(/\/$/, "");
  const paths = [
    "",
    ...(site.rangePages.coreEnabled ? ["/core"] : []),
    ...(site.rangePages.seasonalEnabled ? ["/seasonal"] : []),
    "/instagram",
    "/about",
    "/contact",
    ...getProducts().map((p) => `/products/${p.slug}`),
    ...getPages().map((p) => `/${p.slug}`),
  ];
  return paths.map((p) => ({ url: `${base}${p}` }));
}
