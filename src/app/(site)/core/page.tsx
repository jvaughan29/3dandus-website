import type { Metadata } from "next";
import { ProductList } from "@/components/ProductList";
import { getProducts, getSite } from "@/lib/content";

export function generateMetadata(): Metadata {
  return { title: getSite().home.everydayHeading };
}

export default function CorePage() {
  const site = getSite();
  const products = getProducts().filter((p) => p.type === "normal");
  return <ProductList title={site.home.everydayHeading} intro={site.shop.intro} products={products} />;
}
