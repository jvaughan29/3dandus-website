import Link from "next/link";
import type { SiteConfig } from "@shared/schema";

export function Footer({ site }: { site: SiteConfig }) {
  return (
    <footer className="footer">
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
            {site.nav
              .flatMap((l) => (l.href === "/products" ? [l, { label: site.home.seasonalHeading, href: "/seasonal" }] : [l]))
              .map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3>Information</h3>
          <ul>
            {site.footerLinks.map((l) => (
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
