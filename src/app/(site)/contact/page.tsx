import type { Metadata } from "next";
import { ContactForm } from "@/components/ContactForm";
import { getSite } from "@/lib/content";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  const site = getSite();
  return (
    <div className="container">
      <div className="page-title">
        <h1>Contact us</h1>
        <p>
          Questions about an order or a product? Send us a message or email{" "}
          <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>.
        </p>
      </div>
      <div className="section--tight">
        <ContactForm />
      </div>
    </div>
  );
}
