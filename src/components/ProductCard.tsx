import Link from "next/link";
import { formatPrice } from "@shared/pricing";
import { productImageUrl } from "@/lib/images";
import type { Product } from "@/lib/content";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link href={`/products/${product.slug}`} className="card">
      <div className="card__media">
        <img src={productImageUrl(product.images[0])} alt={product.name} loading="lazy" />
      </div>
      <h3 className="card__title">{product.name}</h3>
      <p className="card__price">{formatPrice(product.priceCents)}</p>
    </Link>
  );
}
