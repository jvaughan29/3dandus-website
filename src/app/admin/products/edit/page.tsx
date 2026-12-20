"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Banner } from "@/components/admin/form";
import { ProductForm } from "@/components/admin/ProductForm";
import { useAdminResource } from "@/lib/use-admin-resource";
import { toCents } from "@shared/pricing";
import type { StoredColour, StoredProduct } from "@shared/rows";
import type { SiteConfig } from "@shared/schema";

export default function EditProductPage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <EditProduct />
    </Suspense>
  );
}

function EditProduct() {
  const slug = useSearchParams().get("slug") ?? "";
  const product = useAdminResource<{ product: StoredProduct }>(`/products/${encodeURIComponent(slug)}`);
  const colours = useAdminResource<{ colours: StoredColour[] }>("/colours");
  const site = useAdminResource<{ site: SiteConfig }>("/site");
  const [saved, setSaved] = useState<{ product: StoredProduct; at: number } | null>(null);

  for (const r of [product, colours, site]) if (r.state.status === "error") return <Banner>{r.state.message}</Banner>;
  if (product.state.status !== "ready" || colours.state.status !== "ready" || site.state.status !== "ready") {
    return <p className="muted" role="status">Loading…</p>;
  }

  const current = saved?.product ?? product.state.data.product;
  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>{current.name}</h1>
          <p className="muted">
            <Link href="/admin/products">All products</Link>
          </p>
        </div>
      </div>
      <ProductForm
        key={current.updatedAt}
        mode="edit"
        initial={current}
        updatedAt={current.updatedAt}
        colours={colours.state.data.colours}
        defaultShippingCents={toCents(site.state.data.site.shippingFlat)}
        savedAt={saved?.at ?? null}
        onSaved={(p) => setSaved({ product: p, at: Date.now() })}
        onReload={() => {
          setSaved(null);
          product.reload();
        }}
      />
    </>
  );
}
