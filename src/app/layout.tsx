import type { Metadata } from "next";
import { GoogleTagManager } from "@next/third-parties/google";
import { Alice, Roboto } from "next/font/google";
import { CartProvider } from "@/components/CartProvider";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WishlistProvider } from "@/components/WishlistProvider";
import { getCatalog, getProducts, getSearchIndex, getSite } from "@/lib/content";
import "@/styles/globals.css";

const alice = Alice({ weight: "400", subsets: ["latin"], variable: "--font-alice", display: "swap" });
const roboto = Roboto({ weight: ["400", "700"], style: ["normal", "italic"], subsets: ["latin"], variable: "--font-roboto", display: "swap" });

const site = getSite();

// Seasonal link sits right after the main products link; its label is the seasonal keyword from site.json.
const nav = [
  { label: "Home", href: "/" },
  ...site.nav.flatMap((item) =>
    item.href === "/products" ? [item, { label: site.home.seasonalHeading, href: "/seasonal" }] : [item],
  ),
];

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} | ${site.tagline}`, template: `%s | ${site.name}` },
  description: site.description,
  openGraph: { siteName: site.name, type: "website", locale: "en_AU" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-AU" className={`${alice.variable} ${roboto.variable}`}>
      <GoogleTagManager gtmId="GTM-KHP6FMFT" />
      <body>
        <CartProvider catalog={getCatalog()}>
          <WishlistProvider>
          {site.announcement && <div className="announcement">{site.announcement}</div>}
          <Header name={site.name} nav={nav} social={site.social} seasonalSlugs={getProducts().filter((p) => p.type === "seasonal").map((p) => p.slug)} searchItems={getSearchIndex()} />
          <main>{children}</main>
          <Footer site={site} />
          </WishlistProvider>
        </CartProvider>
      </body>
    </html>
  );
}
