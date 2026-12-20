import { GoogleTagManager } from "@next/third-parties/google";
import { CartProvider } from "@/components/CartProvider";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WishlistProvider } from "@/components/WishlistProvider";
import { getCatalog, getProducts, getSearchIndex, getSite } from "@/lib/content";

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const site = getSite();
  const nav = [
    { label: "Home", href: "/" },
    ...site.nav.flatMap((item) =>
      item.href === "/products" ? [item, { label: site.home.seasonalHeading, href: "/seasonal" }] : [item],
    ),
  ];

  return (
    <>
      <GoogleTagManager gtmId="GTM-KHP6FMFT" />
      <CartProvider catalog={getCatalog()}>
        <WishlistProvider>
          {site.announcement && <div className="announcement">{site.announcement}</div>}
          <Header name={site.name} nav={nav} social={site.social} seasonalSlugs={getProducts().filter((p) => p.type === "seasonal").map((p) => p.slug)} searchItems={getSearchIndex()} />
          <main>{children}</main>
          <Footer site={site} />
        </WishlistProvider>
      </CartProvider>
    </>
  );
}
