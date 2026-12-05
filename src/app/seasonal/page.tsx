import type { Metadata } from "next";
import { ProductList } from "@/components/ProductList";
import { getProducts, getSite } from "@/lib/content";

export function generateMetadata(): Metadata {
  return { title: getSite().seasonal.keyword };
}

export default function SeasonalPage() {
  const { seasonal } = getSite();
  const products = getProducts().filter((p) => p.type === "seasonal");
  return <ProductList title={getSite().home.seasonalPageHeading.replace("{keyword}", seasonal.keyword)} intro={seasonal.intro} products={products} />;
}
