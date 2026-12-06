import type { MetadataRoute } from "next";
import { getPages, getProducts, getSite } from "@/lib/content";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSite().url.replace(/\/$/, "");
  const paths = [
    "",
    "/products",
    "/seasonal",
    "/instagram",
    "/about",
    "/contact",
    ...getProducts().map((p) => `/products/${p.slug}`),
    ...getPages().map((p) => `/${p.slug}`),
  ];
  return paths.map((p) => ({ url: `${base}${p}` }));
}
