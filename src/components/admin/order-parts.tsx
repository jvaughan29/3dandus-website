import type { AdminOrder } from "@shared/orders";

export const shortId = (id: string) => id.slice(0, 8).toUpperCase();

export function OrderStatus({ order }: { order: AdminOrder }) {
  return (
    <>
      {order.shipped ? <span className="admin-badge admin-badge--ok">Shipped</span> : <span className="admin-badge">To ship</span>}
      {order.refundedAt && (
        <>
          {" "}
          <span className="admin-badge admin-badge--muted">Refunded</span>
        </>
      )}
    </>
  );
}
