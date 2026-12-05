import { ProductCard } from "@/components/ProductCard";
import type { Product } from "@/lib/content";

/** Shared range view used by the Everyday / seasonal pages and the home page. */
export function ProductList({
  title,
  intro,
  products,
  headingLevel = 1,
}: {
  title: string;
  intro?: string;
  products: Product[];
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? "h1" : "h2";
  return (
    <div className="container">
      <div className="page-title">
        <Heading>{title}</Heading>
        {intro && <p>{intro}</p>}
      </div>
      <div className="section--tight">
        <div className="grid grid--2">
          {products.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </div>
    </div>
  );
}
