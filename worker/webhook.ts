import type { Context } from "hono";
import { pickupLines } from "../shared/pickup";
import { customerConfirmationEmail, ownerNotificationEmail, sendEmail, type OrderEmailData } from "./email";
import type { Env } from "./env";
import { subscribeContact } from "./resend";
import { getStripe, Stripe } from "./stripe";
import siteInfo from "./generated/site.json";

export async function handleStripeWebhook(c: Context<{ Bindings: Env }>) {
  const env = c.env;
  const signature = c.req.header("stripe-signature");
  if (!signature) return c.text("Missing signature", 400);

  const body = await c.req.text();
  let event: Stripe.Event;
  try {
    event = await getStripe(env).webhooks.constructEventAsync(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return c.text("Invalid signature", 400);
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === "paid") await markPaid(env, session);
      break;
    }
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const session = event.data.object as Stripe.Checkout.Session;
      await env.DB.prepare("UPDATE orders SET status = 'expired' WHERE stripe_session_id = ? AND status = 'pending'")
        .bind(session.id)
        .run();
      break;
    }
    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      const paymentIntent = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (paymentIntent && charge.refunded) {
        await env.DB.prepare(
          "UPDATE orders SET refunded_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE stripe_payment_intent = ? AND refunded_at IS NULL",
        )
          .bind(paymentIntent)
          .run();
      }
      break;
    }
  }

  return c.json({ received: true });
}

async function markPaid(env: Env, session: Stripe.Checkout.Session) {
  const shipping = session.collected_information?.shipping_details;
  const address = shipping?.address;
  const addressLines = address
    ? [shipping?.name, address.line1, address.line2, [address.city, address.state, address.postal_code].filter(Boolean).join(" "), address.country]
        .filter((l): l is string => Boolean(l))
    : [];
  const email = session.customer_details?.email ?? "";
  const name = session.customer_details?.name ?? shipping?.name ?? null;
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id ?? null;

  // Only the first delivery of the event flips pending -> paid, so emails send once.
  const update = await env.DB.prepare(
    `UPDATE orders SET status = 'paid', paid_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
       email = ?, customer_name = ?, phone = ?, shipping_address = ?, stripe_payment_intent = ?
     WHERE stripe_session_id = ? AND status = 'pending'`,
  )
    .bind(email, name, session.customer_details?.phone ?? null, JSON.stringify(shipping ?? null), paymentIntent, session.id)
    .run();
  if (!update.meta.changes) return;

  const order = await env.DB.prepare(
    "SELECT id, subtotal_cents, shipping_cents, total_cents, pickup_link_id, pickup_address FROM orders WHERE stripe_session_id = ?",
  )
    .bind(session.id)
    .first<{ id: string; subtotal_cents: number; shipping_cents: number; total_cents: number; pickup_link_id: number | null; pickup_address: string | null }>();
  if (!order) return;

  if (order.pickup_link_id) {
    await env.DB.prepare("UPDATE pickup_links SET used_at = COALESCE(used_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) WHERE id = ?")
      .bind(order.pickup_link_id)
      .run();
  }

  const items = await env.DB.prepare(
    "SELECT product_name, colour, size, quantity, unit_price_cents FROM order_items WHERE order_id = ?",
  )
    .bind(order.id)
      .all<{ product_name: string; colour: string; size: string | null; quantity: number; unit_price_cents: number }>();

  const data: OrderEmailData = {
    orderId: order.id,
    customerName: name,
    email,
    address: addressLines,
    pickup: order.pickup_address ? pickupLines(order.pickup_address) : undefined,
    items: items.results.map((i) => ({
      name: i.product_name,
      colour: i.colour,
      size: i.size,
      quantity: i.quantity,
      unitPriceCents: i.unit_price_cents,
    })),
    subtotalCents: order.subtotal_cents,
    shippingCents: order.shipping_cents,
    totalCents: order.total_cents,
  };

  // The order is already saved; an email failure shouldn't make Stripe retry the webhook.
  const sends: Promise<unknown>[] = [sendEmail(env, { to: env.OWNER_EMAIL, ...ownerNotificationEmail(siteInfo.name, data) })];
  if (email) {
    sends.push(sendEmail(env, { to: email, ...customerConfirmationEmail(env, siteInfo.name, siteInfo.leadTime, data) }));
    if (session.metadata?.marketing_opt_in === "1") {
      sends.push(subscribeContact(env, email, "checkout"));
    }
  }
  const results = await Promise.allSettled(sends);
  for (const r of results) if (r.status === "rejected") console.error("Email failed", r.reason);
}
