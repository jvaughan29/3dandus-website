import type { Metadata } from "next";
import { WishlistView } from "@/components/WishlistView";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default function WishlistPage() {
  return (
    <div className="container">
      <div className="page-title">
        <h1>Your wishlist</h1>
      </div>
      <div className="section--tight">
        <WishlistView />
      </div>
    </div>
  );
}
