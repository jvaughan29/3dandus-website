import type { Metadata } from "next";
import { ProductCard } from "@/components/ProductCard";
import { getProducts, getSite } from "@/lib/content";

export const metadata: Metadata = { title: "Shop" };

export default function ProductsPage() {
  const products = getProducts();
  const { shop } = getSite();
  return (
    <div className="container">
      <div className="page-title">
        <h1>Shop</h1>
        {shop.intro && <p>{shop.intro}</p>}
      </div>
      <div className="section--tight">
        <div className="grid">
          {products.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </div>
    </div>
  );
}
