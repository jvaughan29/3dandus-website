"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatPrice } from "@shared/pricing";
import { productImageUrl } from "@/lib/images";
import { prepare, search, tokenise, type SearchItem } from "@/lib/search";

interface Props {
  items: SearchItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Header search: an icon button plus a panel with instant, ranked product results. */
export function SearchBox({ items, open, onOpenChange }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const prepared = useMemo(() => prepare(items), [items]);
  const hasQuery = tokenise(query).length > 0;
  const results = useMemo(() => (hasQuery ? search(prepared, query) : []), [hasQuery, prepared, query]);

  const close = (returnFocus = false) => {
    onOpenChange(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  // Focus the input on open; start fresh each time.
  useEffect(() => {
    if (open) inputRef.current?.focus();
    else {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  // Click outside, Escape, and the "/" or Cmd/Ctrl+K shortcuts.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (open && wrapRef.current && !wrapRef.current.contains(e.target as Node)) onOpenChange(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        e.preventDefault();
        close(true);
        return;
      }
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      const shortcut = (e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey);
      if (shortcut) {
        e.preventDefault();
        onOpenChange(true);
        inputRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, onOpenChange]);

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length === 0) return;
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % results.length : (a - 1 + results.length) % results.length));
    } else if (e.key === "Enter") {
      const target = results[active];
      if (target) {
        e.preventDefault();
        router.push(`/products/${target.slug}`);
        close();
      }
    }
  };

  return (
    <div className="search" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="icon-btn"
        aria-label="Search"
        aria-expanded={open}
        aria-controls="search-panel"
        onClick={() => onOpenChange(!open)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="M15.5 15.5L20 20" />
        </svg>
      </button>

      {open && (
        <div className="search__panel" id="search-panel" role="search">
          <div className="search__field">
            <input
              ref={inputRef}
              type="search"
              className="search__input"
              placeholder="Search products, colours…"
              aria-label="Search products"
              role="combobox"
              aria-expanded="true"
              aria-controls="search-results"
              aria-activedescendant={results[active] ? `search-opt-${results[active].slug}` : undefined}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onInputKeyDown}
            />
            <button type="button" className="search__close" onClick={() => close(true)}>
              Close
            </button>
          </div>

          {!hasQuery ? (
            <p className="search__hint">Search by name, colour or what it&rsquo;s for.</p>
          ) : results.length > 0 ? (
            <ul className="search__results" id="search-results" role="listbox" aria-label="Search results">
              {results.map((r, i) => (
                <li key={r.slug} role="presentation">
                  <Link
                    id={`search-opt-${r.slug}`}
                    role="option"
                    aria-selected={i === active}
                    href={`/products/${r.slug}`}
                    className={`search__result${i === active ? " is-active" : ""}`}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => close()}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={productImageUrl(r.image)} alt="" width={56} height={56} />
                    <span className="search__text">
                      <span className="search__name">{r.name}</span>
                      {r.summary && <span className="search__summary">{r.summary}</span>}
                    </span>
                    <span className="search__price">
                      {r.fromPrice ? "From " : ""}
                      {formatPrice(r.priceCents)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="search__empty" role="status">
              Nothing found for &ldquo;{query.trim()}&rdquo;. <Link href="/contact" onClick={() => close()}>Ask us about a custom order</Link>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
