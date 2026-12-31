import { formatPrice } from "../shared/pricing";
import type { Env } from "./env";

interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string;
  replyTo?: string;
}

export async function sendEmail(env: Env, email: Email, fetchImpl: typeof fetch = fetch): Promise<void> {
  if (!env.RESEND_API_KEY) {
    console.log(`[email not sent: RESEND_API_KEY empty]\nFrom: ${email.from ?? env.EMAIL_FROM}\nTo: ${email.to}\nSubject: ${email.subject}\n\n${email.text}\n`);
    return;
  }
  const res = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: email.from ?? env.EMAIL_FROM,
      to: [email.to],
      subject: email.subject,
      html: email.html,
      text: email.text,
      reply_to: email.replyTo,
    }),
  });
  if (!res.ok) {
    throw new Error(`Resend responded ${res.status}: ${await res.text()}`);
  }
}

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface OrderEmailData {
  orderId: string;
  customerName: string | null;
  email: string;
  address: string[];
  pickup?: string[];
  items: { name: string; colour: string; size?: string | null; quantity: number; unitPriceCents: number }[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

const shortId = (id: string) => id.slice(0, 8).toUpperCase();

const itemOptions = (i: { colour: string; size?: string | null }) => [i.size, i.colour].filter(Boolean).join(", ");

function itemRowsText(d: OrderEmailData) {
  return d.items
    .map((i) => `- ${i.quantity} x ${i.name} (${itemOptions(i)}) ${formatPrice(i.unitPriceCents * i.quantity)}`)
    .join("\n");
}

function itemRowsHtml(d: OrderEmailData) {
  return d.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0">${i.quantity} &times; ${escapeHtml(i.name)} (${escapeHtml(itemOptions(i))})</td><td style="padding:6px 0;text-align:right">${formatPrice(i.unitPriceCents * i.quantity)}</td></tr>`,
    )
    .join("");
}

const shippingLabel = (d: OrderEmailData) => (d.pickup ? "Pickup" : "Shipping");
const shippingAmount = (d: OrderEmailData) => (d.pickup ? "Free" : formatPrice(d.shippingCents));

function totalsHtml(d: OrderEmailData) {
  return `
    <tr><td style="padding:6px 0;border-top:1px solid #ddd">Subtotal</td><td style="padding:6px 0;border-top:1px solid #ddd;text-align:right">${formatPrice(d.subtotalCents)}</td></tr>
    <tr><td style="padding:6px 0">${shippingLabel(d)}</td><td style="padding:6px 0;text-align:right">${shippingAmount(d)}</td></tr>
    <tr><td style="padding:6px 0"><strong>Total (AUD)</strong></td><td style="padding:6px 0;text-align:right"><strong>${formatPrice(d.totalCents)}</strong></td></tr>`;
}

const wrap = (body: string) =>
  `<div style="font-family:Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#1c1c1c;line-height:1.5">${body}</div>`;

export function customerConfirmationEmail(env: Env, siteName: string, leadTime: string, d: OrderEmailData): Omit<Email, "to"> {
  const ref = shortId(d.orderId);
  const greeting = d.customerName ? `Hi ${d.customerName.split(" ")[0]},` : "Hi,";
  const destination = d.pickup ? { heading: "Pickup details", lines: d.pickup } : { heading: "Shipping to", lines: d.address };
  const text = `${greeting}

Thanks for your order! Here's your confirmation.

Order ${ref}
${itemRowsText(d)}

Subtotal: ${formatPrice(d.subtotalCents)}
${shippingLabel(d)}: ${shippingAmount(d)}
Total (AUD): ${formatPrice(d.totalCents)}

${destination.heading}:
${destination.lines.join("\n")}

${leadTime}

Questions? Just reply to this email.
${siteName}`;

  const html = wrap(`
    <h2 style="margin-bottom:4px">Thanks for your order!</h2>
    <p>${escapeHtml(greeting)} Here's your confirmation for order <strong>${ref}</strong>.</p>
    <table style="width:100%;border-collapse:collapse">${itemRowsHtml(d)}${totalsHtml(d)}</table>
    <p><strong>${destination.heading}</strong><br>${destination.lines.map(escapeHtml).join("<br>")}</p>
    <p>${escapeHtml(leadTime)}</p>
    <p>Questions? Just reply to this email.<br>${escapeHtml(siteName)}</p>`);

  return { subject: `Order confirmation ${ref} – ${siteName}`, html, text, replyTo: env.OWNER_EMAIL };
}

export function ownerNotificationEmail(siteName: string, d: OrderEmailData): Omit<Email, "to"> {
  const ref = shortId(d.orderId);
  const destination = d.pickup ? { heading: "Pickup at", lines: d.pickup } : { heading: "Ship to", lines: d.address };
  const text = `New paid order ${ref} (${d.orderId})

Customer: ${d.customerName ?? "-"} <${d.email}>
${itemRowsText(d)}

Subtotal: ${formatPrice(d.subtotalCents)}
${shippingLabel(d)}: ${shippingAmount(d)}
Total: ${formatPrice(d.totalCents)}

${destination.heading}:
${destination.lines.join("\n")}`;

  const html = wrap(`
    <h2>New paid order ${ref}</h2>
    <p>${escapeHtml(d.customerName ?? "-")} &lt;${escapeHtml(d.email)}&gt;<br><small>${escapeHtml(d.orderId)}</small></p>
    <table style="width:100%;border-collapse:collapse">${itemRowsHtml(d)}${totalsHtml(d)}</table>
    <p><strong>${destination.heading}</strong><br>${destination.lines.map(escapeHtml).join("<br>")}</p>`);

  return { subject: `[${siteName}] New ${d.pickup ? "pickup " : ""}order ${ref} – ${formatPrice(d.totalCents)}`, html, text, replyTo: d.email };
}
