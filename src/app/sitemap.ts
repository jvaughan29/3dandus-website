import type { MetadataRoute } from "next";
import { getPages, getPosts, getProducts, getSite } from "@/lib/content";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSite().url.replace(/\/$/, "");
  const paths = [
    "",
    "/products",
    "/blog",
    "/contact",
    ...getProducts().map((p) => `/products/${p.slug}`),
    ...getPosts().map((p) => `/blog/${p.slug}`),
    ...getPages().map((p) => `/${p.slug}`),
  ];
  return paths.map((p) => ({ url: `${base}${p}` }));
}
