import { ProductCard } from "@/components/ProductCard";
import type { Product } from "@/lib/content";

export function ProductList({ title, intro, products }: { title: string; intro?: string; products: Product[] }) {
  return (
    <div className="container">
      <div className="page-title">
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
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
