import type { Metadata } from "next";
import { WishlistView } from "@/components/WishlistView";
import { getSite } from "@/lib/content";
import { continueShoppingHref } from "@shared/ranges";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default function WishlistPage() {
  const site = getSite();
  return (
    <div className="container">
      <div className="page-title">
        <h1>Your wishlist</h1>
      </div>
      <div className="section--tight">
        <WishlistView continueShoppingHref={continueShoppingHref(site)} />
      </div>
    </div>
  );
}
