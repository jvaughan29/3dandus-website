import Link from "next/link";
import { ProductList } from "@/components/ProductList";
import { getProducts, getSite } from "@/lib/content";

export default function HomePage() {
  const site = getSite();
  const seasonal = site.home.range === "seasonal";
  const products = getProducts().filter((p) => p.type === (seasonal ? "seasonal" : "normal"));

  return (
    <>
      <section className="hero">
        <img className="hero__image" src={site.hero.image} alt="" />
        <div className="hero__overlay">
          <div className="container">
            <div className="hero__content">
              <h1>{site.hero.title}</h1>
              <p>{site.hero.subtitle}</p>
            </div>
          </div>
        </div>
      </section>

      <nav className="container range-links" aria-label="Browse ranges">
        <Link href="/products" className={`btn${seasonal ? " btn--outline" : ""}`}>
          {site.home.everydayHeading}
        </Link>
        <Link href="/seasonal" className={`btn${seasonal ? "" : " btn--outline"}`}>
          {site.home.seasonalHeading}
        </Link>
      </nav>

      <section>
        <ProductList
          headingLevel={2}
          title={seasonal ? site.seasonal.keyword : site.home.everydayHeading}
          intro={seasonal ? site.seasonal.intro : site.shop.intro}
          products={products}
        />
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
