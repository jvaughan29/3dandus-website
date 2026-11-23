import type { Metadata } from "next";
import { ProductCard } from "@/components/ProductCard";
import { getProducts } from "@/lib/content";

export const metadata: Metadata = { title: "Shop" };

export default function ProductsPage() {
  const products = getProducts();
  return (
    <div className="container">
      <div className="page-title">
        <h1>Shop</h1>
        <p>All products are made to order.</p>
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
