import Link from "next/link";
import { ProductList } from "@/components/ProductList";
import { getProducts, getSite } from "@/lib/content";
import { isHrefAvailable } from "@shared/ranges";

export default function HomePage() {
  const site = getSite();
  const seasonal = site.home.range === "seasonal";
  const products = getProducts().filter(
    (p) => p.type === (seasonal ? "seasonal" : "normal"),
  );
  const showRangeButtons = site.home.showRangeButtons && site.rangePages.coreEnabled && site.rangePages.seasonalEnabled;
  const showStoryCta = isHrefAvailable(site.home.storyCtaHref, site);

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

      {showRangeButtons && (
        <div className="band band--cool">
          <nav className="container range-links" aria-label="Browse ranges">
            <Link href="/core" className={`btn${seasonal ? " btn--outline" : ""}`}>
              {site.home.everydayHeading}
            </Link>
            <Link href="/seasonal" className={`btn${seasonal ? "" : " btn--outline"}`}>
              {site.home.seasonalHeading}
            </Link>
          </nav>
        </div>
      )}

      <section className="band band--warm">
        <ProductList
          headingLevel={2}
          title={seasonal ? site.seasonal.keyword : site.home.everydayHeading}
          intro={seasonal ? site.seasonal.intro : site.shop.intro}
          products={products}
        />
      </section>

      <section className="section story story--home">
        <div className="container story__grid">
          <div className="story__text">
            <h2>{site.home.storyHeading}</h2>
            {site.home.storyBody.split(/\n\s*\n/).map((para, i) => (
              <p key={i}>{para}</p>
            ))}
            {showStoryCta && (
              <Link href={site.home.storyCtaHref} className="story__cta">
                {site.home.storyCtaLabel} <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
          <div className="story__frame">
            <img src={site.home.storyImage} alt="" />
          </div>
        </div>
      </section>
    </>
  );
}
