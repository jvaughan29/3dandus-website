"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Banner, Card, Field, TextInput } from "@/components/admin/form";
import { OrderStatus, shortId } from "@/components/admin/order-parts";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/dates";
import { useAdminResource } from "@/lib/use-admin-resource";
import type { AdminOrder } from "@shared/orders";
import { formatPrice } from "@shared/pricing";

export default function OrderPage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Order />
    </Suspense>
  );
}

function Order() {
  const id = useSearchParams().get("id") ?? "";
  const { state } = useAdminResource<{ order: AdminOrder }>(`/orders/${encodeURIComponent(id)}`);
  const [updated, setUpdated] = useState<AdminOrder | null>(null);

  if (state.status === "error") return <Banner>{state.message}</Banner>;
  if (state.status !== "ready") return <p className="muted" role="status">Loading…</p>;
  const order = updated ?? state.data.order;

  return (
    <>
      <Link href="/admin/orders" className="admin-back">
        ← All orders
      </Link>
      <div className="admin-pagehead">
        <div>
          <h1>Order {shortId(order.id)}</h1>
          <p className="muted">Paid {formatDateTime(order.paidAt)}</p>
        </div>
        <div>
          <OrderStatus order={order} />
        </div>
      </div>

      <div className="admin-order">
        <div>
          <Card title="Items">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="admin-num">Qty</th>
                  <th className="admin-num">Price</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((i, n) => (
                  <tr key={n}>
                    <td>
                      {i.productName}
                      <div className="muted">{[i.size, i.colour].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="admin-num">{i.quantity}</td>
                    <td className="admin-num">{formatPrice(i.unitPriceCents * i.quantity)}</td>
                  </tr>
                ))}
                <tr>
                  <td colSpan={2}>{order.pickupAddress ? "Pickup" : "Shipping"}</td>
                  <td className="admin-num">{formatPrice(order.shippingCents)}</td>
                </tr>
                <tr className="admin-total">
                  <td colSpan={2}>Total</td>
                  <td className="admin-num">{formatPrice(order.totalCents)}</td>
                </tr>
              </tbody>
            </table>
          </Card>

          <Card title="Customer">
            <dl>
              <dt>Name</dt>
              <dd>{order.name ?? "—"}</dd>
              <dt>Email</dt>
              <dd>{order.email ? <a href={`mailto:${order.email}`}>{order.email}</a> : "—"}</dd>
              <dt>Phone</dt>
              <dd>{order.phone ?? "—"}</dd>
              <dt>{order.pickupAddress ? "Pickup at" : "Deliver to"}</dt>
              <dd>
                {(order.pickupAddress ?? order.address).length > 0 ? (
                  <address className="admin-address">{(order.pickupAddress ?? order.address).join("\n")}</address>
                ) : (
                  "—"
                )}
              </dd>
            </dl>
          </Card>
        </div>

        <Fulfilment order={order} onUpdated={setUpdated} />
      </div>
    </>
  );
}

function Fulfilment({ order, onUpdated }: { order: AdminOrder; onUpdated: (o: AdminOrder) => void }) {
  const [tracking, setTracking] = useState(order.trackingNumber ?? "");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pickup = order.pickupAddress !== null;

  async function save(shipped: boolean) {
    setBusy(true);
    setError("");
    try {
      const res = await adminFetch<{ order: AdminOrder }>(`/orders/${encodeURIComponent(order.id)}/shipping`, {
        method: "PUT",
        body: { shipping: { shipped, trackingNumber: tracking } },
      });
      onUpdated(res.order);
      setTracking(res.order.trackingNumber ?? "");
      setEditing(false);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.fields.trackingNumber || err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const form = (
    <>
      {!pickup && (
        <Field label="Tracking number" hint="Optional. Leave blank if there isn’t one.">
          <TextInput value={tracking} onChange={(e) => setTracking(e.target.value)} autoComplete="off" />
        </Field>
      )}
      <div className="admin-modal__actions" style={{ justifyContent: "flex-start" }}>
        <button type="button" className="btn btn--sm" disabled={busy} onClick={() => save(true)}>
          {order.shipped ? "Save tracking" : pickup ? "Mark as handed over" : "Mark as shipped"}
        </button>
        {editing && (
          <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => (setEditing(false), setTracking(order.trackingNumber ?? ""))}>
            Cancel
          </button>
        )}
      </div>
    </>
  );

  return (
    <Card title={pickup ? "Pickup" : "Shipping"}>
      {error && <Banner>{error}</Banner>}
      {order.refundedAt && <p className="muted">This order was refunded {formatDateTime(order.refundedAt)}.</p>}
      {!order.shipped ? (
        form
      ) : (
        <>
          <dl>
            <dt>{pickup ? "Handed over" : "Shipped"}</dt>
            <dd>{formatDateTime(order.shippedAt)}</dd>
            {!pickup && (
              <>
                <dt>Tracking</dt>
                <dd>{order.trackingNumber ?? "None"}</dd>
              </>
            )}
          </dl>
          {editing ? (
            <div style={{ marginTop: 16 }}>{form}</div>
          ) : (
            <div className="admin-modal__actions" style={{ justifyContent: "flex-start", marginTop: 16 }}>
              {!pickup && (
                <button type="button" className="btn btn--outline btn--sm" onClick={() => setEditing(true)}>
                  Edit tracking
                </button>
              )}
              <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => save(false)}>
                {pickup ? "Undo handed over" : "Undo shipped"}
              </button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
