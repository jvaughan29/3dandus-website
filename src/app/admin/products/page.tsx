"use client";

import Link from "next/link";
import { Banner, Swatch } from "@/components/admin/form";
import { mediaUrl } from "@/lib/images";
import { useAdminResource } from "@/lib/use-admin-resource";
import { formatPrice } from "@shared/pricing";
import type { StoredColour, StoredProduct } from "@shared/rows";

export default function ProductsPage() {
  const products = useAdminResource<{ products: StoredProduct[] }>("/products");
  const colours = useAdminResource<{ colours: StoredColour[] }>("/colours");

  if (products.state.status === "error") return <Banner>{products.state.message}</Banner>;
  if (colours.state.status === "error") return <Banner>{colours.state.message}</Banner>;
  if (products.state.status !== "ready" || colours.state.status !== "ready") return <p className="muted" role="status">Loading…</p>;

  const colourById = new Map(colours.state.data.colours.map((c) => [c.id, c]));
  const list = [...products.state.data.products].sort((a, b) => Number(a.hidden) - Number(b.hidden) || a.type.localeCompare(b.type) || a.sortOrder - b.sortOrder);

  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>Products</h1>
          <p className="muted">{list.length} {list.length === 1 ? "product" : "products"}</p>
        </div>
        <Link href="/admin/products/new" className="btn">
          Add product
        </Link>
      </div>

      <div className="admin-card admin-tablewrap">
        <table className="admin-table admin-table--stack">
          <thead>
            <tr>
              <th aria-label="Photo" />
              <th>Name</th>
              <th>Range</th>
              <th>Price</th>
              <th>Colours</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.slug}>
                <td className="cell-thumb">{p.images[0] ? <img className="admin-table__thumb" src={mediaUrl(p.images[0].thumbKey ?? p.images[0].key)} alt="" /> : <span className="admin-table__thumb" style={{ display: "block" }} />}</td>
                <td className="cell-name">
                  <Link className="admin-table__name" href={`/admin/products/edit?slug=${p.slug}`}>
                    {p.name}
                  </Link>
                </td>
                <td className="cell-range">{p.type === "seasonal" ? "Seasonal" : "Core"}</td>
                <td className="cell-price">{p.sizes.length > 1 ? "From " : ""}{formatPrice(p.priceCents)}</td>
                <td className="cell-dots">
                  <div className="admin-dots">
                    {p.colourIds.map((id) => {
                      const c = colourById.get(id);
                      return c ? <span key={id} title={c.name}><Swatch colour={c} size={16} /></span> : null;
                    })}
                    {p.colourIds.length === 0 && <span className="muted">None</span>}
                  </div>
                </td>
                <td className="cell-status">{p.hidden ? <span className="admin-badge admin-badge--muted">Hidden</span> : <span className="admin-badge admin-badge--ok">Visible</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
