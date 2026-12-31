import type { Context } from "hono";
import { priceCart } from "../shared/pricing";
import { checkoutRequestSchema } from "../shared/schema";
import { catalog } from "./catalog";
import type { Env } from "./env";
import { findPickupLink, type PickupLinkRow } from "./pickup";
import { getStripe } from "./stripe";

export async function handleCheckout(c: Context<{ Bindings: Env }>) {
  if (!catalog.acceptingOrders) {
    return c.json({ error: "We're not taking new orders right now." }, 503);
  }

  const parsed = checkoutRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid cart." }, 400);

  // Prices always come from our own catalog, never from the browser.
  const cart = priceCart(parsed.data.items, catalog);
  if (cart.invalid.length > 0 || cart.lines.length === 0) {
    return c.json({ error: "Some items in your cart are no longer available. Please review your cart." }, 400);
  }

  const env = c.env;
  let pickup: PickupLinkRow | null = null;
  if (parsed.data.pickupToken) {
    const found = await findPickupLink(env.DB, parsed.data.pickupToken);
    if ("error" in found) return c.json({ error: found.error }, 400);
    pickup = found.link;
  }

  const orderId = crypto.randomUUID();
  const shippingCents = pickup ? 0 : cart.shippingCents;
  const totalCents = cart.subtotalCents + shippingCents;

  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO orders (id, status, subtotal_cents, shipping_cents, total_cents, pickup_link_id, pickup_address) VALUES (?, 'pending', ?, ?, ?, ?, ?)",
    ).bind(orderId, cart.subtotalCents, shippingCents, totalCents, pickup?.id ?? null, pickup?.address ?? null),
    ...cart.lines.map((l) =>
      env.DB.prepare(
        "INSERT INTO order_items (order_id, product_slug, product_name, colour, size, quantity, unit_price_cents) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).bind(orderId, l.product.slug, l.product.name, l.colour?.name ?? "", l.size?.name ?? null, l.quantity, l.unitCents),
    ),
  ]);

  const site = env.SITE_URL.replace(/\/$/, "");
  try {
    const session = await getStripe(env).checkout.sessions.create({
      mode: "payment",
      client_reference_id: orderId,
      metadata: {
        order_id: orderId,
        ...(parsed.data.marketingOptIn ? { marketing_opt_in: "1" } : {}),
      },
      line_items: cart.lines.map((l) => ({
        quantity: l.quantity,
        price_data: {
          currency: "aud",
          unit_amount: l.unitCents,
          product_data: { name: `${l.product.name} (${[l.size?.name, l.colour?.name].filter(Boolean).join(", ")})` },
        },
      })),
      phone_number_collection: { enabled: true },
      ...(pickup
        ? { custom_text: { submit: { message: "Pickup order: the pickup details are emailed to you once you've paid." } } }
        : {
            shipping_address_collection: { allowed_countries: ["AU"] },
            shipping_options: [
              {
                shipping_rate_data: {
                  type: "fixed_amount" as const,
                  display_name: "Standard shipping (Australia)",
                  fixed_amount: { amount: cart.shippingCents, currency: "aud" },
                },
              },
            ],
          }),
      // Abandoned carts expire after an hour so the `expired` webhook tidies up pending orders.
      expires_at: Math.floor(Date.now() / 1000) + 60 * 60,
      success_url: `${site}/checkout/success`,
      cancel_url: `${site}/cart`,
    });

    await env.DB.prepare("UPDATE orders SET stripe_session_id = ? WHERE id = ?").bind(session.id, orderId).run();
    return c.json({ url: session.url });
  } catch (err) {
    console.error("Stripe session creation failed", err);
    await env.DB.prepare("DELETE FROM orders WHERE id = ?").bind(orderId).run();
    return c.json({ error: "We couldn't start checkout. Please try again." }, 502);
  }
}
