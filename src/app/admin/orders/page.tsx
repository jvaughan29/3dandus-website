"use client";

import Link from "next/link";
import { useState } from "react";
import { Banner } from "@/components/admin/form";
import { OrderStatus, shortId } from "@/components/admin/order-parts";
import { formatDate } from "@/lib/dates";
import { useAdminResource } from "@/lib/use-admin-resource";
import type { AdminOrder } from "@shared/orders";
import { formatPrice } from "@shared/pricing";

type Filter = "toShip" | "shipped" | "all";

export default function OrdersPage() {
  const { state } = useAdminResource<{ orders: AdminOrder[] }>("/orders");
  const [filter, setFilter] = useState<Filter | null>(null);

  if (state.status === "error") return <Banner>{state.message}</Banner>;
  if (state.status !== "ready") return <p className="muted" role="status">Loading…</p>;

  const orders = state.data.orders;
  const toShip = orders.filter((o) => !o.shipped && !o.refundedAt);
  const shipped = orders.filter((o) => o.shipped);
  const active = filter ?? (toShip.length > 0 ? "toShip" : "all");
  const shown = active === "toShip" ? toShip : active === "shipped" ? shipped : orders;

  const tabs: [Filter, string, number][] = [
    ["toShip", "To ship", toShip.length],
    ["shipped", "Shipped", shipped.length],
    ["all", "All", orders.length],
  ];

  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>Orders</h1>
          <p className="muted">Paid orders, newest first.</p>
        </div>
      </div>

      <div className="admin-tabs" role="group" aria-label="Filter orders">
        {tabs.map(([key, label, count]) => (
          <button key={key} type="button" className="admin-tab" aria-pressed={active === key} onClick={() => setFilter(key)}>
            {label} ({count})
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="admin-card admin-empty">
          <p>{active === "toShip" ? "Nothing waiting to be shipped." : "No orders here yet."}</p>
        </div>
      ) : (
        <div className="admin-card admin-tablewrap">
          <table className="admin-table admin-table--stack">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Items</th>
                <th className="admin-num">Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.id}>
                  <td className="cell-order">
                    <Link className="admin-table__name" href={`/admin/orders/view?id=${encodeURIComponent(o.id)}`}>
                      {shortId(o.id)}
                    </Link>
                    <div className="muted">{formatDate(o.paidAt)}</div>
                  </td>
                  <td className="cell-customer">
                    {o.name ?? "—"}
                    <div className="muted">{o.email}</div>
                  </td>
                  <td className="cell-items">{o.items.map((i) => `${i.quantity} × ${i.productName}`).join(", ")}</td>
                  <td className="admin-num cell-total">{formatPrice(o.totalCents)}</td>
                  <td className="cell-status">
                    <OrderStatus order={o} />
                    {o.trackingNumber && <div className="muted">{o.trackingNumber}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
