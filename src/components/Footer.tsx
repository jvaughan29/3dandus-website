import Link from "next/link";
import { footerShopLinks } from "@/lib/site-navigation";
import { isHrefAvailable } from "@shared/ranges";
import type { SiteConfig } from "@shared/schema";
import { SubscribeForm } from "./SubscribeForm";

export function Footer({ site }: { site: SiteConfig }) {
  return (
    <footer className="footer">
      {site.newsletter.enabled && (
        <div className="footer__subscribe">
          <div className="container">
            <SubscribeForm
              source="footer"
              variant="band"
              heading={site.newsletter.heading}
              intro={site.newsletter.intro}
            />
          </div>
        </div>
      )}
      <div className="container footer__inner">
        <div>
          <h3>{site.name}</h3>
          <p className="muted">{site.tagline}</p>
          <p>
            <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>
          </p>
        </div>
        <div>
          <h3>Shop</h3>
          <ul>
            {footerShopLinks(site).map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Information</h3>
          <ul>
            {site.footerLinks.filter((l) => isHrefAvailable(l.href, site)).map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
            {site.social.map((l) => (
              <li key={l.href}>
                <a href={l.href} target="_blank" rel="noopener noreferrer">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="footer__bottom">
        &copy; {new Date().getFullYear()} {site.name}. All rights reserved.
      </div>
    </footer>
  );
}
