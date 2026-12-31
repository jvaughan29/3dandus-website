import type { Metadata } from "next";
import { CartView } from "@/components/CartView";
import { getSite } from "@/lib/content";
import { continueShoppingHref } from "@shared/ranges";

export const metadata: Metadata = { title: "Cart", robots: { index: false } };

export default function CartPage() {
  const site = getSite();
  return (
    <div className="container">
      <div className="page-title">
        <h1>Your cart</h1>
      </div>
      <div className="section--tight">
        <CartView pausedMessage={site.pausedMessage} continueShoppingHref={continueShoppingHref(site)} newsletterEnabled={site.newsletter.enabled} />
      </div>
    </div>
  );
}
