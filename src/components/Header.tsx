"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "./CartProvider";

interface Props {
  name: string;
  nav: { label: string; href: string }[];
}

export function Header({ name, nav }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { count, ready } = useCart();

  return (
    <header className="header">
      <div className="container header__inner">
        <Link href="/" className="header__logo" onClick={() => setOpen(false)}>
          {name}
        </Link>
        <nav className={`header__nav${open ? " is-open" : ""}`} aria-label="Main">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href || pathname.startsWith(item.href + "/") ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="header__actions">
          <Link href="/cart" className="icon-btn" aria-label={`Cart${ready && count ? `, ${count} items` : ""}`}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 7h12l-1 13H7L6 7Z" />
              <path d="M9 7a3 3 0 0 1 6 0" />
            </svg>
            {ready && count > 0 && <span className="cart-count">{count}</span>}
          </Link>
          <button
            type="button"
            className="icon-btn menu-toggle"
            aria-label="Menu"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
