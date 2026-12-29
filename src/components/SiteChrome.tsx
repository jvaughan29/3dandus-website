import { GoogleTagManager } from "@next/third-parties/google";
import { CartProvider } from "@/components/CartProvider";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WishlistProvider } from "@/components/WishlistProvider";
import { getCatalog, getProducts, getSearchIndex, getSite } from "@/lib/content";
import { headerNavigation } from "@/lib/site-navigation";

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const site = getSite();
  const products = getProducts();

  return (
    <>
      <GoogleTagManager gtmId="GTM-KHP6FMFT" />
      <CartProvider catalog={getCatalog()}>
        <WishlistProvider>
          {site.announcement && <div className="announcement">{site.announcement}</div>}
          <Header
            name={site.name}
            nav={headerNavigation(site)}
            social={site.social}
            coreSlugs={products.filter((p) => p.type === "normal").map((p) => p.slug)}
            seasonalSlugs={products.filter((p) => p.type === "seasonal").map((p) => p.slug)}
            searchItems={getSearchIndex()}
          />
          <main>{children}</main>
          <Footer site={site} />
        </WishlistProvider>
      </CartProvider>
    </>
  );
}
