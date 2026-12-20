import { pickupLines } from "../../shared/pickup";
import { addressLines, shippingUpdateSchema, type AdminOrder, type OrderItem } from "../../shared/orders";
import { NOW_SQL } from "./db";
import { notFound, readBody, type Ctx } from "./http";
import { newAdminApp } from "./types";

export const orderRoutes = newAdminApp();

interface OrderRow {
  id: string;
  paid_at: string | null;
  email: string | null;
  customer_name: string | null;
  phone: string | null;
  shipping_address: string | null;
  pickup_address: string | null;
  subtotal_cents: number;
  shipping_cents: number;
  total_cents: number;
  shipped: number;
  shipped_at: string | null;
  tracking_number: string | null;
  refunded_at: string | null;
}
interface ItemRow {
  order_id: string;
  product_name: string;
  colour: string;
  size: string | null;
  quantity: number;
  unit_price_cents: number;
}

const COLUMNS =
  "id, paid_at, email, customer_name, phone, shipping_address, pickup_address, subtotal_cents, shipping_cents, total_cents, shipped, shipped_at, tracking_number, refunded_at";
const LIST_LIMIT = 300;

function toOrder(row: OrderRow, items: ItemRow[]): AdminOrder {
  return {
    id: row.id,
    paidAt: row.paid_at,
    email: row.email,
    name: row.customer_name,
    phone: row.phone,
    address: addressLines(row.shipping_address),
    pickupAddress: row.pickup_address ? pickupLines(row.pickup_address) : null,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    shipped: row.shipped === 1,
    shippedAt: row.shipped_at,
    trackingNumber: row.tracking_number,
    refundedAt: row.refunded_at,
    items: items
      .filter((i) => i.order_id === row.id)
      .map((i): OrderItem => ({ productName: i.product_name, colour: i.colour, size: i.size, quantity: i.quantity, unitPriceCents: i.unit_price_cents })),
  };
}

async function loadOrders(db: D1Database, where: string, ...params: unknown[]): Promise<AdminOrder[]> {
  const [orders, items] = await db.batch([
    db.prepare(`SELECT ${COLUMNS} FROM orders WHERE status = 'paid' ${where} ORDER BY paid_at DESC LIMIT ${LIST_LIMIT}`).bind(...params),
    db
      .prepare(
        `SELECT order_id, product_name, colour, size, quantity, unit_price_cents FROM order_items
         WHERE order_id IN (SELECT id FROM orders WHERE status = 'paid' ${where} ORDER BY paid_at DESC LIMIT ${LIST_LIMIT}) ORDER BY id`,
      )
      .bind(...params),
  ]);
  return (orders.results as unknown as OrderRow[]).map((o) => toOrder(o, items.results as unknown as ItemRow[]));
}

// Only paid orders are listed: unpaid ones are abandoned or expired checkouts.
orderRoutes.get("/", async (c) => c.json({ orders: await loadOrders(c.env.DB, "") }));

orderRoutes.get("/:id", async (c) => {
  const [order] = await loadOrders(c.env.DB, "AND id = ?", c.req.param("id"));
  return order ? c.json({ order }) : notFound(c, "Order");
});

orderRoutes.put("/:id/shipping", async (c: Ctx) => {
  const id = c.req.param("id");
  const body = await readBody(c, "shipping", shippingUpdateSchema);
  if ("response" in body) return body.response;
  const { shipped, trackingNumber } = body.value;

  const [existing] = await loadOrders(c.env.DB, "AND id = ?", id);
  if (!existing) return notFound(c, "Order");

  await c.env.DB.prepare(
    `UPDATE orders SET shipped = ?, tracking_number = ?,
       shipped_at = CASE WHEN ? = 1 THEN COALESCE(shipped_at, ${NOW_SQL}) ELSE NULL END
     WHERE id = ?`,
  )
    .bind(shipped ? 1 : 0, shipped ? trackingNumber : null, shipped ? 1 : 0, id)
    .run();

  const [order] = await loadOrders(c.env.DB, "AND id = ?", id);
  return c.json({ order });
});
