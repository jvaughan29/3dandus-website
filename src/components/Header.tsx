"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { FaFacebookF, FaInstagram, FaTiktok } from "react-icons/fa6";
import type { SearchItem } from "@/lib/search";
import { useCart } from "./CartProvider";
import { SearchBox } from "./SearchBox";
import { useWishlist } from "./WishlistProvider";

const SOCIAL_ICONS: Record<string, React.ReactNode> = {
  Instagram: <FaInstagram aria-hidden="true" />,
  Facebook: <FaFacebookF aria-hidden="true" />,
  TikTok: <FaTiktok aria-hidden="true" />,
};

interface Props {
  name: string;
  nav: { label: string; href: string }[];
  social: { label: string; href: string }[];
  /** Slugs of products that belong under the seasonal ("Moments") tab */
  seasonalSlugs: string[];
  /** Product index for the search panel */
  searchItems: SearchItem[];
}

export function Header({ name, nav, social, seasonalSlugs, searchItems }: Props) {
  const pathname = usePathname();
  // Product pages live under /products/ regardless of range, so map seasonal ones to the seasonal tab.
  const productSlug = pathname.startsWith("/products/") ? pathname.slice("/products/".length) : null;
  const activePath = productSlug && seasonalSlugs.includes(productSlug) ? "/seasonal" : pathname;
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // The mobile menu and the search panel share the same space, so only one is open at a time.
  const onSearchOpenChange = useCallback((next: boolean) => {
    setSearchOpen(next);
    if (next) setOpen(false);
  }, []);
  const socialLinks = social.filter((s) => s.label in SOCIAL_ICONS);
  const { count, ready } = useCart();
  const wishlist = useWishlist();

  return (
    <header className="header">
      <div className="container header__inner">
        <Link href="/" className="header__logo" aria-label={name} onClick={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.webp" alt={name} width={1000} height={372} />
        </Link>
        <nav className={`header__nav${open ? " is-open" : ""}`} aria-label="Main">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={activePath === item.href || (item.href !== "/" && activePath.startsWith(item.href + "/")) ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="header__right">
        <div className="header__actions">
          <SearchBox items={searchItems} open={searchOpen} onOpenChange={onSearchOpenChange} />
          <Link href="/wishlist" className="icon-btn" aria-label={`Wishlist${wishlist.ready && wishlist.count ? `, ${wishlist.count} items` : ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 20.5s-8-4.7-8-10.6A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 8 2.5c0 5.9-8 10.6-8 10.6z" />
            </svg>
            {wishlist.ready && wishlist.count > 0 && <span className="cart-count">{wishlist.count}</span>}
          </Link>
          <Link href="/cart" className="icon-btn" aria-label={`Cart${ready && count ? `, ${count} items` : ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2.5 3.5h2.8l2.4 11.2a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.76L20 7.5H6.2" />
              <circle cx="9.5" cy="19.5" r="1.3" />
              <circle cx="17" cy="19.5" r="1.3" />
            </svg>
            {ready && count > 0 && <span className="cart-count">{count}</span>}
          </Link>
          <button
            type="button"
            className="icon-btn menu-toggle"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => {
              setOpen((o) => !o);
              setSearchOpen(false);
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
        <div className="header__social">
            {socialLinks.map((s) => (
              <a key={s.href} href={s.href} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={s.label}>
                {SOCIAL_ICONS[s.label]}
              </a>
            ))}
        </div>
        </div>
      </div>
    </header>
  );
}
