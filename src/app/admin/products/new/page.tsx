"use client";

import { Banner } from "@/components/admin/form";
import { blankProduct, ProductForm } from "@/components/admin/ProductForm";
import { useAdminResource } from "@/lib/use-admin-resource";
import { toCents } from "@shared/pricing";
import type { StoredColour } from "@shared/rows";
import type { SiteConfig } from "@shared/schema";

export default function NewProductPage() {
  const colours = useAdminResource<{ colours: StoredColour[] }>("/colours");
  const site = useAdminResource<{ site: SiteConfig }>("/site");

  if (colours.state.status === "error") return <Banner>{colours.state.message}</Banner>;
  if (site.state.status === "error") return <Banner>{site.state.message}</Banner>;
  if (colours.state.status !== "ready" || site.state.status !== "ready") return <p className="muted" role="status">Loading…</p>;

  return (
    <>
      <div className="admin-pagehead">
        <h1>New product</h1>
      </div>
      <ProductForm
        mode="create"
        initial={blankProduct()}
        colours={colours.state.data.colours}
        defaultShippingCents={toCents(site.state.data.site.shippingFlat)}
      />
    </>
  );
}
