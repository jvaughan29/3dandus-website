import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { getProducts, getSite } from "@/lib/content";

export default function HomePage() {
  const site = getSite();
  const featured = getProducts().filter((p) => p.featured);

  return (
    <>
      <section className="hero">
        <img className="hero__image" src={site.hero.image} alt="" />
        <div className="hero__overlay">
          <div className="container">
            <div className="hero__content">
              <h1>{site.hero.title}</h1>
              <p>{site.hero.subtitle}</p>
              <Link href={site.hero.ctaHref} className="btn">
                {site.hero.ctaLabel}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section__head">
            <h2>{site.home.featuredHeading}</h2>
            <Link href="/products" className="link-arrow">
              View all →
            </Link>
          </div>
          <div className="grid">
            {featured.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </div>
      </section>

      <section className="section section--surface">
        <div className="container split">
          <img src={site.home.storyImage} alt="" />
          <div>
            <h2>{site.home.storyHeading}</h2>
            <p className="muted">{site.home.storyBody}</p>
            <Link href={site.home.storyCtaHref} className="btn btn--outline">
              {site.home.storyCtaLabel}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
