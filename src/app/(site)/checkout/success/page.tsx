import type { Metadata } from "next";
import Link from "next/link";
import { ClearCartOnMount } from "@/components/ClearCartOnMount";
import { getSite } from "@/lib/content";
import { continueShoppingHref } from "@shared/ranges";

export const metadata: Metadata = { title: "Order confirmed", robots: { index: false } };

export default function SuccessPage() {
  const site = getSite();
  return (
    <div className="container">
      <ClearCartOnMount />
      <div className="center">
        <h1>Thank you for your order!</h1>
        <p className="muted">
          A confirmation email is on its way. {site.leadTime} If you have any questions, email{" "}
          <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>.
        </p>
        <Link href={continueShoppingHref(site)} className="btn">
          Continue shopping
        </Link>
      </div>
    </div>
  );
}
