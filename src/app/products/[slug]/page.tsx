import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPrice } from "@shared/pricing";
import { ProductGallery } from "@/components/ProductGallery";
import { PurchasePanel } from "@/components/PurchasePanel";
import { getProduct, getProducts, getSite } from "@/lib/content";
import { productImageUrl } from "@/lib/images";

export const dynamicParams = false;

export function generateStaticParams() {
  return getProducts().map((p) => ({ slug: p.slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = getProduct((await params).slug);
  if (!product) return {};
  return {
    title: product.name,
    description: product.summary,
    openGraph: { images: [productImageUrl(product.images[0])] },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = getProduct((await params).slug);
  if (!product) notFound();
  const site = getSite();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary,
    image: product.images.map((i) => new URL(productImageUrl(i), site.url).toString()),
    offers: (product.sizes.length ? product.sizes.map((s) => s.priceCents) : [product.priceCents]).map((cents) => ({
      "@type": "Offer",
      priceCurrency: "AUD",
      price: (cents / 100).toFixed(2),
      availability: "https://schema.org/MadeToOrder",
    })),
  };

  return (
    <div className="container">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href={product.type === "seasonal" ? "/seasonal" : "/products"}>
          {product.type === "seasonal" ? getSite().seasonal.keyword : "Everyday"}
        </Link>{" "}
        / {product.name}
      </nav>
      <div className="product">
        <ProductGallery images={product.images.map(productImageUrl)} alt={product.name} />
        <div>
          <h1>{product.name}</h1>
          <PurchasePanel
            slug={product.slug}
            colours={product.colours}
            sizes={product.sizes}
            priceCents={product.priceCents}
            pausedMessage={site.pausedMessage}
          />
          <div className="product__notes">
            <p>{site.leadTime}</p>
            <p>Shipping within Australia: {formatPrice(product.shippingCents)} flat rate.</p>
          </div>
          <div className="prose" style={{ marginTop: 24 }}>
            <div dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />
            {product.details.length > 0 && (
              <ul className="details-list">
                {product.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
