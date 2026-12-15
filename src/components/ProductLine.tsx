import Link from "next/link";
import { formatPrice, type PricedLine } from "@shared/pricing";
import { productImageUrl } from "@/lib/images";

/** A product row shared by the cart and wishlist: thumbnail, name, variant, and caller-supplied actions + right-hand column. */
export function ProductLine({ line, actions, aside }: { line: PricedLine; actions: React.ReactNode; aside: React.ReactNode }) {
  return (
    <div className="cart__line">
      <img className="cart__thumb" src={productImageUrl(line.product.image)} alt="" />
      <div>
        <Link href={`/products/${line.product.slug}`} className="cart__name">
          {line.product.name}
        </Link>
        <div className="cart__meta">
          {line.colour && <span className="cart__dot" style={{ backgroundColor: line.colour.hex }} />}
          {line.size ? `${line.size.name} · ` : ""}{line.colour ? `${line.colour.name} · ` : ""}{formatPrice(line.unitCents)}
        </div>
        <div className="cart__actions">{actions}</div>
      </div>
      <div className="cart__total">{aside}</div>
    </div>
  );
}
