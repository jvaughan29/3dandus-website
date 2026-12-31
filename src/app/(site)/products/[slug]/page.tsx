import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductGallery } from "@/components/ProductGallery";
import { PurchasePanel } from "@/components/PurchasePanel";
import { getProduct, getProducts, getSite } from "@/lib/content";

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
    openGraph: { images: [product.images[0].url] },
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
    image: product.images.map((i) => new URL(i.url, site.url).toString()),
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
        <Link href={product.type === "seasonal" ? "/seasonal" : "/core"}>
          {product.type === "seasonal" ? site.home.seasonalHeading : site.home.everydayHeading}
        </Link>{" "}
        / {product.name}
      </nav>
      <div className="product">
        <ProductGallery images={product.images} alt={product.name} />
        <div>
          <h1>{product.name}</h1>
          <PurchasePanel
            slug={product.slug}
            colours={product.colours}
            sizes={product.sizes}
            priceCents={product.priceCents}
            pausedMessage={site.pausedMessage}
            newsletterEnabled={site.newsletter.enabled}
          />
          <div className="prose" style={{ marginTop: 24 }}>
            {product.description.map((para, i) => (
              <p key={i}>{para}</p>
            ))}
            {product.specs.map((s) => (
              <p key={s.label}>
                <strong>{s.label}:</strong> {s.value}
              </p>
            ))}
            {product.careNote && (
              <p>
                <em>{product.careNote}</em>
              </p>
            )}
          </div>
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </div>
  );
}
