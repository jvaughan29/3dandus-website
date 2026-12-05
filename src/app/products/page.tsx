import type { Metadata } from "next";
import { ProductList } from "@/components/ProductList";
import { getProducts, getSite } from "@/lib/content";

export const metadata: Metadata = { title: "Everyday" };

export default function ProductsPage() {
  const products = getProducts().filter((p) => p.type === "normal");
  return <ProductList title={getSite().home.everydayHeading} intro={getSite().shop.intro} products={products} />;
}
