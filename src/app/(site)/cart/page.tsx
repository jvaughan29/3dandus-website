import type { Metadata } from "next";
import { CartView } from "@/components/CartView";
import { getSite } from "@/lib/content";

export const metadata: Metadata = { title: "Cart", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="container">
      <div className="page-title">
        <h1>Your cart</h1>
      </div>
      <div className="section--tight">
        <CartView pausedMessage={getSite().pausedMessage} />
      </div>
    </div>
  );
}
