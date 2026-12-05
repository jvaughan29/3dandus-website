import Link from "next/link";
import { formatPrice } from "@shared/pricing";
import { isStudioShot, productImageUrl } from "@/lib/images";
import type { Product } from "@/lib/content";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link href={`/products/${product.slug}`} className="card">
      <div className="card__media">
        <img
          src={productImageUrl(product.images[0])}
          alt={product.name}
          loading="lazy"
          className={isStudioShot(product.images[0]) ? "studio" : undefined}
        />
      </div>
      <h3 className="card__title">{product.name}</h3>
      {product.summary && <p className="card__excerpt">{product.summary}</p>}
      <p className="card__price">{product.sizes.length > 1 ? "From " : ""}{formatPrice(product.priceCents)}</p>
    </Link>
  );
}
