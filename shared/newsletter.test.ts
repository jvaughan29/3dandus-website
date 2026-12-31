import { describe, expect, it } from "vitest";
import {
  RESEND_UNSUBSCRIBE_PLACEHOLDER,
  emailDraftInputSchema,
  emailDraftReadySchema,
  renderBroadcastEmail,
  validateScheduledAt,
  type EmailProductCard,
} from "./newsletter";

const site = { name: "3D&US", url: "https://3dandus.com.au", contactEmail: "contact@3dandus.com.au" };
const sampleProducts: EmailProductCard[] = [
  { slug: "trove", name: "Trove", priceCents: 3500, fromPrice: false, imageKey: "products/trove/1.thumb.webp", summary: "Tray" },
  { slug: "tree", name: "Christmas Tree", priceCents: 2200, fromPrice: true, imageKey: "products/tree/1.thumb.webp", summary: "Tree" },
];

describe("newsletter validation", () => {
  it("allows saving an incomplete draft but requires subject and body to send", () => {
    const draft = emailDraftInputSchema.safeParse({ subject: "", bodyMarkdown: "" });
    expect(draft.success).toBe(true);

    const ready = emailDraftReadySchema.safeParse(draft.data);
    expect(ready.success).toBe(false);
    if (!ready.success) {
      expect(ready.error.issues.map((i) => i.path.join("."))).toEqual(expect.arrayContaining(["subject", "bodyMarkdown"]));
    }
  });

  it("enforces CTA pairing and rejects unsafe links or >4 products", () => {
    const badHref = emailDraftInputSchema.safeParse({ ctaUrl: "javascript:alert(1)" });
    expect(badHref.success).toBe(false);

    const halfCta = emailDraftReadySchema.safeParse({ subject: "Hi", bodyMarkdown: "Hello", ctaLabel: "Shop", ctaUrl: "" });
    expect(halfCta.success).toBe(false);

    const tooMany = emailDraftInputSchema.safeParse({ productSlugs: ["a", "b", "c", "d", "e"] });
    expect(tooMany.success).toBe(false);
  });

  it("validates scheduling bounds (1 minute to 30 days ahead)", () => {
    const now = Date.parse("2026-12-31T00:00:00.000Z");
    expect(validateScheduledAt("not-a-date", now).ok).toBe(false);
    expect(validateScheduledAt("2026-12-31T00:00:30.000Z", now).ok).toBe(false);
    expect(validateScheduledAt("2027-02-05T00:00:00.000Z", now).ok).toBe(false);
    const valid = validateScheduledAt("2027-01-05T09:00:00+11:00", now);
    expect(valid).toEqual({ ok: true, iso: "2027-01-04T22:00:00.000Z" });
  });
});

describe("renderBroadcastEmail", () => {
  it("renders markdown, hero, products, CTA, and Resend unsubscribe placeholder safely", () => {
    const { html, text } = renderBroadcastEmail({
      draft: {
        subject: "Christmas pieces are live",
        previewText: "Handmade in Melbourne",
        heroImageKey: "email/banner.jpg",
        bodyMarkdown: "## Festive drop\n\nCheck out [our range](/seasonal) and ignore <script>alert(1)</script> or [bad](javascript:alert(1)).",
        ctaLabel: "Shop Christmas",
        ctaUrl: "/seasonal",
      },
      products: sampleProducts,
      site,
      mode: "broadcast",
    });

    expect(html).toContain("Handmade in Melbourne");
    expect(html).toContain("https://3dandus.com.au/media/email/banner.jpg");
    expect(html).toContain('href="https://3dandus.com.au/seasonal"');
    expect(html).toContain("Trove");
    expect(html).toContain("From $22");
    expect(html).toContain(`href="${RESEND_UNSUBSCRIBE_PLACEHOLDER}"`);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("javascript:alert");
    expect(html).toContain("contact@3dandus.com.au");

    expect(text).toContain("Christmas pieces are live");
    expect(text).toContain("our range (https://3dandus.com.au/seasonal)");
    expect(text).toContain("Shop Christmas: https://3dandus.com.au/seasonal");
    expect(text).toContain(`Unsubscribe: ${RESEND_UNSUBSCRIBE_PLACEHOLDER}`);
  });

  it("uses local relative media URLs in preview mode and non-placeholder unsubscribe in test mode", () => {
    const preview = renderBroadcastEmail({
      draft: { subject: "Hi", previewText: "", heroImageKey: "site/hero.webp", bodyMarkdown: "Hello", ctaLabel: "", ctaUrl: "" },
      products: [sampleProducts[0]],
      site,
      mode: "preview",
    });
    expect(preview.html).toContain('src="/media/site/hero.webp"');
    expect(preview.html).toContain('src="/images/logo.webp"');
    expect(preview.html).toContain('href="#unsubscribe-preview"');

    const test = renderBroadcastEmail({
      draft: { subject: "Hi", previewText: "", heroImageKey: null, bodyMarkdown: "Hello", ctaLabel: "", ctaUrl: "" },
      products: [],
      site,
      mode: "test",
    });
    expect(test.html).toContain('href="https://3dandus.com.au/?unsubscribe=preview"');
    expect(test.html).not.toContain(RESEND_UNSUBSCRIBE_PLACEHOLDER);
  });
});
