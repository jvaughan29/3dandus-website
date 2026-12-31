import { Marked, type RendererObject } from "marked";
import { z } from "zod";
import { formatPrice } from "./pricing";
import { slugSchema } from "./schema";

export const EMAIL_DRAFT_STATUSES = ["draft", "scheduled", "queued", "sent", "canceled"] as const;
export type EmailDraftStatus = (typeof EMAIL_DRAFT_STATUSES)[number];

export const MAX_FEATURED_PRODUCTS = 4;
export const MAX_SCHEDULE_DAYS = 30;
export const MIN_SCHEDULE_LEAD_MS = 60_000;
export const RESEND_UNSUBSCRIBE_PLACEHOLDER = "{{{RESEND_UNSUBSCRIBE_URL}}}";

export const subscribeRequestSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(200),
  source: z.enum(["footer", "paused", "checkout", "admin"]).optional().default("footer"),
  /** Honeypot field — real users leave this empty. */
  website: z.string().optional(),
  turnstileToken: z.string().max(4096).optional(),
});
export type SubscribeRequest = z.infer<typeof subscribeRequestSchema>;

export const adminSubscriberInputSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(200),
});

const safeOptionalHref = z
  .string()
  .trim()
  .max(500)
  .default("")
  .refine((h) => h === "" || h.startsWith("/") || /^https?:\/\/\S+$/.test(h), "Use a page like /seasonal or a full https:// link.");

export const emailInstagramCardSchema = z.object({
  imageKey: z.string().trim().min(1).max(300),
  permalink: z
    .string()
    .trim()
    .max(500)
    .refine((u) => /^https:\/\/(www\.)?instagram\.com\/\S+$/i.test(u), "Must be an Instagram link."),
  caption: z.string().trim().max(280).default(""),
  handle: z.string().trim().max(60).default(""),
  isVideo: z.boolean().optional().default(false),
});
export type EmailInstagramCard = z.infer<typeof emailInstagramCardSchema>;

export const emailDraftInputSchema = z.object({
  subject: z.string().trim().max(200).default(""),
  previewText: z.string().trim().max(240).default(""),
  heroImageKey: z
    .string()
    .trim()
    .max(300)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  bodyMarkdown: z.string().max(20_000).default(""),
  productSlugs: z
    .array(slugSchema)
    .max(MAX_FEATURED_PRODUCTS, `Choose up to ${MAX_FEATURED_PRODUCTS} featured products.`)
    .default([])
    .transform((slugs) => [...new Set(slugs)]),
  instagramCard: emailInstagramCardSchema.nullable().optional().default(null),
  ctaLabel: z.string().trim().max(80).default(""),
  ctaUrl: safeOptionalHref,
});
export type EmailDraftInput = z.infer<typeof emailDraftInputSchema>;

export const emailDraftReadySchema = emailDraftInputSchema.superRefine((d, ctx) => {
  if (!d.subject.trim()) {
    ctx.addIssue({ code: "custom", path: ["subject"], message: "Enter a subject line before sending." });
  }
  if (!d.bodyMarkdown.trim()) {
    ctx.addIssue({ code: "custom", path: ["bodyMarkdown"], message: "Write an email message before sending." });
  }
  if (d.ctaLabel && !d.ctaUrl) {
    ctx.addIssue({ code: "custom", path: ["ctaUrl"], message: "Add a link for the button, or clear the button label." });
  }
  if (d.ctaUrl && !d.ctaLabel) {
    ctx.addIssue({ code: "custom", path: ["ctaLabel"], message: "Add a label for the button, or clear the button link." });
  }
});

export const emailSendRequestSchema = z.object({
  scheduledAt: z.string().trim().min(1).optional(),
});

export function validateScheduledAt(scheduledAt: string, now = Date.now()): { ok: true; iso: string } | { ok: false; error: string } {
  const ms = Date.parse(scheduledAt);
  if (Number.isNaN(ms)) return { ok: false, error: "Choose a valid date and time." };
  if (ms < now + MIN_SCHEDULE_LEAD_MS) return { ok: false, error: "Choose a time at least a minute in the future." };
  if (ms > now + MAX_SCHEDULE_DAYS * 86_400_000) {
    return { ok: false, error: `Broadcasts can be scheduled up to ${MAX_SCHEDULE_DAYS} days ahead.` };
  }
  return { ok: true, iso: new Date(ms).toISOString() };
}

export interface EmailDraftRecord {
  id: number;
  subject: string;
  previewText: string;
  heroImageKey: string | null;
  bodyMarkdown: string;
  productSlugs: string[];
  instagramCard: EmailInstagramCard | null;
  ctaLabel: string;
  ctaUrl: string;
  status: EmailDraftStatus;
  resendBroadcastId: string | null;
  scheduledAt: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface EmailProductCard {
  slug: string;
  name: string;
  priceCents: number;
  fromPrice: boolean;
  imageKey: string;
  summary: string;
}

export interface EmailImageOption {
  key: string;
  label: string;
}

export interface ResendSubscriber {
  id: string;
  email: string;
  unsubscribed: boolean;
  createdAt: string | null;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function resolveEmailUrl(href: string, siteUrl: string): string | null {
  const trimmed = href.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/")) {
    return `${siteUrl.replace(/\/$/, "")}${trimmed}`;
  }
  if (/^https?:\/\/\S+$/i.test(trimmed) || /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function renderEmailMarkdown(markdown: string, siteUrl: string): string {
  const renderer: RendererObject = {
    html({ text }) {
      return escapeHtml(text);
    },
    paragraph({ tokens }) {
      return `<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:#4d0e13;">${this.parser.parseInline(tokens)}</p>`;
    },
    heading({ tokens, depth }) {
      const sizes: Record<number, string> = { 1: "26px", 2: "22px", 3: "18px", 4: "16px", 5: "15px", 6: "15px" };
      const size = sizes[depth] ?? "18px";
      const level = Math.min(depth, 4);
      return `<h${level} style="margin:24px 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:400;letter-spacing:0.03em;font-size:${size};line-height:1.25;color:#4d0e13;">${this.parser.parseInline(tokens)}</h${level}>`;
    },
    blockquote({ tokens }) {
      return `<blockquote style="margin:18px 0;padding:12px 16px;border-left:3px solid #e8bab4;background:#f4ddc2;border-radius:4px;color:#4d0e13;">${this.parser.parse(tokens)}</blockquote>`;
    },
    list({ ordered, items }) {
      const tag = ordered ? "ol" : "ul";
      const body = items.map((item) => this.listitem(item)).join("");
      return `<${tag} style="margin:0 0 16px;padding-left:22px;font-size:16px;line-height:1.65;color:#4d0e13;">${body}</${tag}>`;
    },
    listitem(item) {
      const inner = item.loose ? this.parser.parse(item.tokens) : this.parser.parseInline(item.tokens);
      return `<li style="margin:0 0 6px;">${inner}</li>`;
    },
    hr() {
      return `<hr style="border:0;border-top:1px solid #e8bab4;margin:24px 0;">`;
    },
    strong({ tokens }) {
      return `<strong style="font-weight:600;color:#4d0e13;">${this.parser.parseInline(tokens)}</strong>`;
    },
    em({ tokens }) {
      return `<em>${this.parser.parseInline(tokens)}</em>`;
    },
    del({ tokens }) {
      return `<del>${this.parser.parseInline(tokens)}</del>`;
    },
    codespan({ text }) {
      return `<code style="font-family:ui-monospace,Menlo,monospace;font-size:14px;background:#f4ddc2;padding:2px 5px;border-radius:4px;">${escapeHtml(text)}</code>`;
    },
    code({ text }) {
      return `<pre style="margin:0 0 16px;padding:12px;background:#f4ddc2;border-radius:6px;overflow-x:auto;font-family:ui-monospace,Menlo,monospace;font-size:13px;line-height:1.5;color:#4d0e13;"><code>${escapeHtml(text)}</code></pre>`;
    },
    br() {
      return "<br>";
    },
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      const safe = resolveEmailUrl(href, siteUrl);
      if (!safe) return label;
      return `<a href="${escapeHtml(safe)}" style="color:#6d161d;text-decoration:underline;">${label}</a>`;
    },
    image({ href, text }) {
      const safe = resolveEmailUrl(href, siteUrl);
      if (!safe) return escapeHtml(text);
      return `<img src="${escapeHtml(safe)}" alt="${escapeHtml(text)}" style="display:block;max-width:100%;height:auto;border-radius:6px;margin:16px 0;">`;
    },
  };

  const marked = new Marked({ gfm: true, breaks: true });
  marked.use({ renderer });
  return (marked.parse(markdown.trim(), { async: false }) as string).trim();
}

function renderProductsHtml(products: EmailProductCard[], siteUrl: string, mediaBase: string): string {
  if (products.length === 0) return "";
  const origin = siteUrl.replace(/\/$/, "");

  const cardCell = (p: EmailProductCard, fullWidth: boolean) => {
    const href = `${origin}/products/${encodeURIComponent(p.slug)}`;
    const img = `${mediaBase}${p.imageKey}`;
    const price = `${p.fromPrice ? "From " : ""}${formatPrice(p.priceCents)}`;
    return `<td valign="top" width="${fullWidth ? "100%" : "50%"}" style="padding:8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#efe0d1;border:1px solid #e8bab4;border-radius:8px;overflow:hidden;">
        <tr>
          <td>
            <a href="${escapeHtml(href)}" style="display:block;text-decoration:none;">
              <img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" width="${fullWidth ? "520" : "248"}" style="display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border:0;">
            </a>
          </td>
        </tr>
        <tr>
          <td style="padding:12px 14px 14px;">
            <a href="${escapeHtml(href)}" style="display:block;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.3;color:#4d0e13;text-decoration:none;margin-bottom:4px;">${escapeHtml(p.name)}</a>
            <div style="font-size:14px;font-weight:600;color:#6d161d;">${escapeHtml(price)}</div>
          </td>
        </tr>
      </table>
    </td>`;
  };

  if (products.length === 1) {
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px -8px 16px;width:calc(100% + 16px);">
      <tr>${cardCell(products[0], true)}</tr>
    </table>`;
  }

  const rows: string[] = [];
  for (let i = 0; i < products.length; i += 2) {
    const left = cardCell(products[i], false);
    const right = products[i + 1] ? cardCell(products[i + 1], false) : `<td width="50%" style="padding:8px;"></td>`;
    rows.push(`<tr>${left}${right}</tr>`);
  }

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px -8px 16px;width:calc(100% + 16px);">
    ${rows.join("")}
  </table>`;
}

function renderInstagramCardHtml(card: EmailInstagramCard | null | undefined, mediaBase: string): string {
  if (!card) return "";
  const img = `${mediaBase}${card.imageKey}`;
  const headerLabel = card.handle ? `@${card.handle.replace(/^@/, "")}` : "Instagram";
  const cta = card.isVideo ? "Watch reel on Instagram &rarr;" : "View on Instagram &rarr;";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 16px;background:#efe0d1;border:1px solid #e8bab4;border-radius:8px;overflow:hidden;">
    <tr>
      <td style="padding:10px 14px;border-bottom:1px solid #e8bab4;font-size:13px;color:#7a4a4d;">
        <strong style="color:#4d0e13;">${escapeHtml(headerLabel)}</strong> &middot; Instagram
      </td>
    </tr>
    <tr>
      <td>
        <a href="${escapeHtml(card.permalink)}" style="display:block;text-decoration:none;">
          <img src="${escapeHtml(img)}" alt="${escapeHtml(card.caption || `Instagram post by ${headerLabel}`)}" width="544" style="display:block;width:100%;height:auto;max-height:460px;object-fit:cover;border:0;">
        </a>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 16px 16px;">
        ${card.caption ? `<p style="margin:0 0 10px;font-size:14px;line-height:1.55;color:#4d0e13;">${escapeHtml(card.caption)}</p>` : ""}
        <a href="${escapeHtml(card.permalink)}" style="font-size:14px;font-weight:600;color:#6d161d;text-decoration:underline;">${cta}</a>
      </td>
    </tr>
  </table>`;
}

function markdownToPlainText(markdown: string, siteUrl: string): string {
  return markdown
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) => {
      const resolved = resolveEmailUrl(href, siteUrl);
      return resolved ? `${label} (${resolved})` : label;
    })
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface RenderBroadcastOptions {
  draft: {
    subject: string;
    previewText: string;
    heroImageKey: string | null;
    bodyMarkdown: string;
    instagramCard?: EmailInstagramCard | null;
    ctaLabel: string;
    ctaUrl: string;
  };
  products: EmailProductCard[];
  site: {
    name: string;
    url: string;
    contactEmail: string;
  };
  mode: "broadcast" | "test" | "preview";
}

export function renderBroadcastEmail({ draft, products, site, mode }: RenderBroadcastOptions): { html: string; text: string } {
  const origin = site.url.replace(/\/$/, "");
  const mediaBase = mode === "preview" ? "/media/" : `${origin}/media/`;
  const logoSrc = mode === "preview" ? "/images/logo.webp" : `${origin}/images/logo.webp`;
  const unsubscribeUrl = mode === "broadcast" ? RESEND_UNSUBSCRIBE_PLACEHOLDER : mode === "test" ? `${origin}/?unsubscribe=preview` : "#unsubscribe-preview";

  const preheader = draft.previewText.trim()
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#efe0d1;">${escapeHtml(draft.previewText.trim())}${"&nbsp;&zwnj;".repeat(24)}</div>`
    : "";

  const heroHtml = draft.heroImageKey
    ? `<tr>
        <td style="padding:0 28px 20px;">
          <img src="${escapeHtml(`${mediaBase}${draft.heroImageKey}`)}" alt="" width="544" style="display:block;width:100%;height:auto;border-radius:8px;border:0;">
        </td>
      </tr>`
    : "";

  const bodyHtml = draft.bodyMarkdown.trim()
    ? renderEmailMarkdown(draft.bodyMarkdown, origin)
    : `<p style="margin:0;color:#7a4a4d;font-style:italic;">Start writing your message to see a live preview.</p>`;

  const productsHtml = renderProductsHtml(products, origin, mediaBase);
  const instagramHtml = renderInstagramCardHtml(draft.instagramCard, mediaBase);

  const safeCtaUrl = draft.ctaLabel.trim() && draft.ctaUrl.trim() ? resolveEmailUrl(draft.ctaUrl, origin) : null;
  const ctaHtml = safeCtaUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px auto 8px;">
        <tr>
          <td align="center" bgcolor="#6d161d" style="border-radius:6px;">
            <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;padding:13px 28px;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;color:#efe0d1;text-decoration:none;border-radius:6px;">${escapeHtml(draft.ctaLabel.trim())}</a>
          </td>
        </tr>
      </table>`
    : "";

  const displayHost = origin.replace(/^https?:\/\//, "");

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(draft.subject || site.name)}</title>
</head>
<body style="margin:0;padding:0;background:#efe0d1;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#4d0e13;-webkit-text-size-adjust:100%;">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#efe0d1;">
  <tr>
    <td align="center" style="padding:28px 14px 40px;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#fff8f0;border:1px solid #e8bab4;border-radius:10px;overflow:hidden;">
        <tr>
          <td align="center" style="padding:28px 28px 20px;">
            <a href="${escapeHtml(origin)}" style="display:inline-block;text-decoration:none;">
              <img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(site.name)}" width="136" style="display:block;width:136px;height:auto;border:0;">
            </a>
          </td>
        </tr>
        ${heroHtml}
        <tr>
          <td style="padding:4px 28px 28px;">
            ${bodyHtml}
            ${productsHtml}
            ${instagramHtml}
            ${ctaHtml}
          </td>
        </tr>
        <tr>
          <td style="padding:20px 28px;background:#f4ddc2;border-top:1px solid #e8bab4;text-align:center;font-size:13px;line-height:1.6;color:#7a4a4d;">
            <p style="margin:0 0 6px;"><strong style="color:#4d0e13;">${escapeHtml(site.name)}</strong> &middot; Melbourne, Australia</p>
            <p style="margin:0 0 8px;">Questions? Reply to this email or write to <a href="mailto:${escapeHtml(site.contactEmail)}" style="color:#6d161d;text-decoration:underline;">${escapeHtml(site.contactEmail)}</a></p>
            <p style="margin:0;">
              <a href="${escapeHtml(origin)}" style="color:#6d161d;text-decoration:underline;">${escapeHtml(displayHost)}</a>
              &nbsp;&middot;&nbsp;
              <a href="${mode === "broadcast" ? unsubscribeUrl : escapeHtml(unsubscribeUrl)}" style="color:#6d161d;text-decoration:underline;">Unsubscribe</a>
            </p>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;

  const textParts: string[] = [];
  if (draft.subject.trim()) textParts.push(draft.subject.trim());
  const plainBody = markdownToPlainText(draft.bodyMarkdown, origin);
  if (plainBody) textParts.push(plainBody);
  if (products.length > 0) {
    const list = products
      .map((p) => `- ${p.name} (${p.fromPrice ? "From " : ""}${formatPrice(p.priceCents)}): ${origin}/products/${p.slug}`)
      .join("\n");
    textParts.push(`Featured pieces:\n${list}`);
  }
  if (draft.instagramCard) {
    const handle = draft.instagramCard.handle ? `@${draft.instagramCard.handle.replace(/^@/, "")}` : "Instagram";
    const lines = [`From ${handle} on Instagram:`];
    if (draft.instagramCard.caption) lines.push(draft.instagramCard.caption);
    lines.push(draft.instagramCard.permalink);
    textParts.push(lines.join("\n"));
  }
  if (safeCtaUrl) {
    textParts.push(`${draft.ctaLabel.trim()}: ${safeCtaUrl}`);
  }
  textParts.push(
    `--\n${site.name} · Melbourne, Australia\n${origin}\nQuestions? Reply to this email or write to ${site.contactEmail}\nUnsubscribe: ${unsubscribeUrl}`,
  );

  return { html, text: textParts.join("\n\n") };
}
