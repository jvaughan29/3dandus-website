import {
  adminSubscriberInputSchema,
  emailDraftInputSchema,
  emailDraftReadySchema,
  emailInstagramCardSchema,
  emailSendRequestSchema,
  renderBroadcastEmail,
  validateScheduledAt,
  type EmailDraftRecord,
  type EmailDraftStatus,
  type EmailImageOption,
  type EmailInstagramCard,
  type EmailProductCard,
} from "../../shared/newsletter";
import { fieldErrors } from "../../shared/form";
import { siteSchema, type ProductRecord, type SiteConfig } from "../../shared/schema";
import { sendEmail } from "../email";
import type { Env } from "../env";
import { getFeed } from "../instagram";
import {
  ResendApiError,
  cancelBroadcast,
  createBroadcast,
  deleteBroadcast,
  deleteContact,
  getBroadcast,
  isMarketingConfigured,
  listAllSegmentContacts,
  marketingFrom,
  sendBroadcast,
  setContactUnsubscribed,
  subscribeContact,
} from "../resend";
import { loadContent, NOW_SQL } from "./db";
import { missingMedia, notFound, readBody, rejected, stale } from "./http";
import { newAdminApp } from "./types";

interface DraftRow {
  id: number;
  subject: string;
  preview_text: string;
  hero_image_key: string | null;
  body_markdown: string;
  product_slugs: string;
  instagram_card: string | null;
  cta_label: string;
  cta_url: string;
  status: EmailDraftStatus;
  resend_broadcast_id: string | null;
  scheduled_at: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string;
}

const COLUMNS =
  "id, subject, preview_text, hero_image_key, body_markdown, product_slugs, instagram_card, cta_label, cta_url, status, resend_broadcast_id, scheduled_at, sent_at, created_at, updated_at, updated_by";

function parseSlugs(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === "string") : [];
  } catch {
    return [];
  }
}

function parseInstagramCard(raw: string | null): EmailInstagramCard | null {
  if (!raw) return null;
  try {
    const parsed = emailInstagramCardSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function toDraft(row: DraftRow): EmailDraftRecord {
  return {
    id: row.id,
    subject: row.subject,
    previewText: row.preview_text,
    heroImageKey: row.hero_image_key,
    bodyMarkdown: row.body_markdown,
    productSlugs: parseSlugs(row.product_slugs),
    instagramCard: parseInstagramCard(row.instagram_card),
    ctaLabel: row.cta_label,
    ctaUrl: row.cta_url,
    status: row.status,
    resendBroadcastId: row.resend_broadcast_id,
    scheduledAt: row.scheduled_at,
    sentAt: row.sent_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

function toProductCards(products: ProductRecord[]): EmailProductCard[] {
  return products
    .filter((p) => !p.hidden && p.images.length > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      priceCents: p.priceCents,
      fromPrice: p.sizes.length > 1,
      imageKey: p.images[0].thumbKey ?? p.images[0].key,
      summary: p.summary,
    }));
}

function collectSiteImages(site: SiteConfig, products: ProductRecord[]): EmailImageOption[] {
  const seen = new Set<string>();
  const options: EmailImageOption[] = [];
  const add = (key: string | null | undefined, label: string) => {
    if (!key || seen.has(key)) return;
    seen.add(key);
    options.push({ key, label });
  };
  add(site.hero.image, "Homepage hero banner");
  add(site.home.storyImage, "Homepage story photo");
  add(site.about.storyImage, "About page photo");
  for (const p of products) {
    if (!p.hidden && p.images[0]) add(p.images[0].key, `Product: ${p.name}`);
  }
  return options;
}

async function listDraftRows(db: D1Database): Promise<DraftRow[]> {
  const { results } = await db.prepare(`SELECT ${COLUMNS} FROM email_drafts ORDER BY updated_at DESC, id DESC LIMIT 100`).all<DraftRow>();
  return results;
}

async function findDraftRow(db: D1Database, rawId: string): Promise<DraftRow | null> {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return db.prepare(`SELECT ${COLUMNS} FROM email_drafts WHERE id = ?`).bind(id).first<DraftRow>();
}

async function syncPendingStatuses(env: Env, rows: DraftRow[], fetchImpl: typeof fetch): Promise<DraftRow[]> {
  if (!isMarketingConfigured(env)) return rows;
  const pending = rows.filter((r) => (r.status === "scheduled" || r.status === "queued") && r.resend_broadcast_id);
  if (pending.length === 0) return rows;

  const updates = await Promise.allSettled(
    pending.map(async (row) => {
      const remote = await getBroadcast(env, row.resend_broadcast_id!, fetchImpl);
      if (remote.status !== row.status || remote.sentAt !== row.sent_at || remote.scheduledAt !== row.scheduled_at) {
        await env.DB.prepare("UPDATE email_drafts SET status = ?, scheduled_at = ?, sent_at = ? WHERE id = ?")
          .bind(remote.status, remote.scheduledAt, remote.sentAt, row.id)
          .run();
        return { ...row, status: remote.status, scheduled_at: remote.scheduledAt, sent_at: remote.sentAt };
      }
      return row;
    }),
  );

  const byId = new Map<number, DraftRow>();
  for (const res of updates) {
    if (res.status === "fulfilled") byId.set(res.value.id, res.value);
  }
  return rows.map((r) => byId.get(r.id) ?? r);
}

async function loadSiteAndProducts(env: Env) {
  const { site: rawSite, products } = await loadContent(env.DB);
  const parsed = rawSite ? siteSchema.safeParse(rawSite.data) : null;
  const site: SiteConfig | null = parsed?.success ? parsed.data : null;
  return {
    siteInfo: {
      name: site?.name ?? "3D&US",
      url: (site?.url ?? env.SITE_URL).replace(/\/$/, ""),
      contactEmail: site?.contactEmail ?? env.OWNER_EMAIL,
    },
    instagramHandle: site?.instagram.handle ?? "",
    products: toProductCards(products),
    siteImages: site ? collectSiteImages(site, products) : [],
  };
}

function resolveSelectedProducts(slugs: string[], allProducts: EmailProductCard[]): EmailProductCard[] {
  const bySlug = new Map(allProducts.map((p) => [p.slug, p]));
  return slugs.map((s) => bySlug.get(s)).filter((p): p is EmailProductCard => Boolean(p));
}

function resendErrorStatus(err: unknown): { status: 400 | 502; message: string } {
  if (err instanceof ResendApiError) {
    return { status: err.status >= 400 && err.status < 500 ? 400 : 502, message: err.message };
  }
  return { status: 502, message: err instanceof Error ? err.message : "Resend request failed." };
}

export function createEmailRoutes(fetchImpl: typeof fetch = fetch) {
  const routes = newAdminApp();

  routes.get("/", async (c) => {
    const [{ siteInfo, products, siteImages }, rawRows] = await Promise.all([
      loadSiteAndProducts(c.env),
      listDraftRows(c.env.DB),
    ]);
    const rows = await syncPendingStatuses(c.env, rawRows, fetchImpl);
    return c.json({
      configured: isMarketingConfigured(c.env),
      from: marketingFrom(c.env),
      replyTo: c.env.OWNER_EMAIL,
      site: siteInfo,
      drafts: rows.map(toDraft),
      products,
      siteImages,
    });
  });

  routes.post("/drafts", async (c) => {
    const body = await readBody(c, "draft", emailDraftInputSchema);
    if ("response" in body) return body.response;
    const d = body.value;

    const missing = await missingMedia(c.env, [d.heroImageKey, d.instagramCard?.imageKey ?? null]);
    if (missing.length > 0) {
      const field = d.heroImageKey && missing.includes(d.heroImageKey) ? "heroImageKey" : "instagramCard";
      return rejected(c, { [field]: "That image could not be found. Choose or upload it again." });
    }

    const admin = c.get("adminEmail");
    const inserted = await c.env.DB.prepare(
      `INSERT INTO email_drafts (subject, preview_text, hero_image_key, body_markdown, product_slugs, instagram_card, cta_label, cta_url, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${COLUMNS}`,
    )
      .bind(
        d.subject,
        d.previewText,
        d.heroImageKey,
        d.bodyMarkdown,
        JSON.stringify(d.productSlugs),
        d.instagramCard ? JSON.stringify(d.instagramCard) : null,
        d.ctaLabel,
        d.ctaUrl,
        admin,
      )
      .first<DraftRow>();

    const drafts = (await listDraftRows(c.env.DB)).map(toDraft);
    const created = inserted ? toDraft(inserted) : drafts[0];
    return c.json({ draft: created, drafts }, 201);
  });

  routes.put("/drafts/:id", async (c) => {
    const existing = await findDraftRow(c.env.DB, c.req.param("id"));
    if (!existing) return notFound(c, "Email draft");
    if (existing.status !== "draft") {
      return c.json({ error: "Only drafts can be edited. Cancel a scheduled broadcast first to edit it." }, 409);
    }

    const body = await readBody(c, "draft", emailDraftInputSchema);
    if ("response" in body) return body.response;
    if (body.updatedAt && body.updatedAt !== existing.updated_at) return stale(c);
    const d = body.value;

    const missing = await missingMedia(c.env, [d.heroImageKey, d.instagramCard?.imageKey ?? null]);
    if (missing.length > 0) {
      const field = d.heroImageKey && missing.includes(d.heroImageKey) ? "heroImageKey" : "instagramCard";
      return rejected(c, { [field]: "That image could not be found. Choose or upload it again." });
    }

    await c.env.DB.prepare(
      `UPDATE email_drafts
       SET subject = ?, preview_text = ?, hero_image_key = ?, body_markdown = ?, product_slugs = ?, instagram_card = ?, cta_label = ?, cta_url = ?,
           updated_at = ${NOW_SQL}, updated_by = ?
       WHERE id = ?`,
    )
      .bind(
        d.subject,
        d.previewText,
        d.heroImageKey,
        d.bodyMarkdown,
        JSON.stringify(d.productSlugs),
        d.instagramCard ? JSON.stringify(d.instagramCard) : null,
        d.ctaLabel,
        d.ctaUrl,
        c.get("adminEmail"),
        existing.id,
      )
      .run();

    const updated = await findDraftRow(c.env.DB, String(existing.id));
    const drafts = (await listDraftRows(c.env.DB)).map(toDraft);
    return c.json({ draft: updated ? toDraft(updated) : null, drafts });
  });

  routes.post("/drafts/:id/duplicate", async (c) => {
    const existing = await findDraftRow(c.env.DB, c.req.param("id"));
    if (!existing) return notFound(c, "Email");

    const inserted = await c.env.DB.prepare(
      `INSERT INTO email_drafts (subject, preview_text, hero_image_key, body_markdown, product_slugs, instagram_card, cta_label, cta_url, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${COLUMNS}`,
    )
      .bind(
        existing.subject ? `${existing.subject} (copy)`.slice(0, 200) : "",
        existing.preview_text,
        existing.hero_image_key,
        existing.body_markdown,
        existing.product_slugs,
        existing.instagram_card,
        existing.cta_label,
        existing.cta_url,
        c.get("adminEmail"),
      )
      .first<DraftRow>();

    const drafts = (await listDraftRows(c.env.DB)).map(toDraft);
    return c.json({ draft: inserted ? toDraft(inserted) : drafts[0], drafts }, 201);
  });

  routes.delete("/drafts/:id", async (c) => {
    const existing = await findDraftRow(c.env.DB, c.req.param("id"));
    if (!existing) return notFound(c, "Email draft");
    if (existing.status !== "draft" && existing.status !== "canceled") {
      return c.json({ error: "Sent and scheduled broadcasts can't be deleted. Cancel a scheduled broadcast first." }, 409);
    }

    await c.env.DB.prepare("DELETE FROM email_drafts WHERE id = ?").bind(existing.id).run();
    const drafts = (await listDraftRows(c.env.DB)).map(toDraft);
    return c.json({ drafts });
  });

  routes.post("/drafts/:id/test", async (c) => {
    const row = await findDraftRow(c.env.DB, c.req.param("id"));
    if (!row) return notFound(c, "Email draft");
    const draft = toDraft(row);

    const ready = emailDraftReadySchema.safeParse(draft);
    if (!ready.success) return rejected(c, fieldErrors(ready.error));

    const { siteInfo, products } = await loadSiteAndProducts(c.env);
    const { html, text } = renderBroadcastEmail({
      draft: ready.data,
      products: resolveSelectedProducts(ready.data.productSlugs, products),
      site: siteInfo,
      mode: "test",
    });

    const recipient = c.get("adminEmail");
    try {
      await sendEmail(
        c.env,
        {
          from: marketingFrom(c.env),
          to: recipient,
          replyTo: c.env.OWNER_EMAIL,
          subject: `[Test] ${ready.data.subject}`,
          html,
          text,
        },
        fetchImpl,
      );
    } catch (err) {
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not send test email: ${message}` }, status);
    }

    return c.json({ ok: true, sentTo: recipient, simulated: !c.env.RESEND_API_KEY });
  });

  routes.post("/drafts/:id/send", async (c) => {
    if (!isMarketingConfigured(c.env)) {
      return c.json({ error: "Resend marketing isn't set up yet (RESEND_API_KEY and RESEND_SEGMENT_ID are required)." }, 503);
    }

    const row = await findDraftRow(c.env.DB, c.req.param("id"));
    if (!row) return notFound(c, "Email draft");
    if (row.status !== "draft") {
      return c.json({ error: `This email is already ${row.status}.` }, 409);
    }

    const payload = await c.req.json().catch(() => ({}));
    const sendParsed = emailSendRequestSchema.safeParse(payload ?? {});
    if (!sendParsed.success) return c.json({ error: "Invalid send request." }, 400);

    let scheduledIso: string | undefined;
    if (sendParsed.data.scheduledAt) {
      const checked = validateScheduledAt(sendParsed.data.scheduledAt);
      if (!checked.ok) return rejected(c, { scheduledAt: checked.error });
      scheduledIso = checked.iso;
    }

    const draft = toDraft(row);
    const ready = emailDraftReadySchema.safeParse(draft);
    if (!ready.success) return rejected(c, fieldErrors(ready.error));

    const { siteInfo, products } = await loadSiteAndProducts(c.env);
    const { html, text } = renderBroadcastEmail({
      draft: ready.data,
      products: resolveSelectedProducts(ready.data.productSlugs, products),
      site: siteInfo,
      mode: "broadcast",
    });

    let createdId: string | null = null;
    try {
      const created = await createBroadcast(
        c.env,
        {
          name: ready.data.subject.slice(0, 100),
          subject: ready.data.subject,
          html,
          text,
          from: marketingFrom(c.env),
          replyTo: c.env.OWNER_EMAIL,
        },
        fetchImpl,
      );
      createdId = created.id;
      await sendBroadcast(c.env, created.id, scheduledIso, fetchImpl);

      const nextStatus: EmailDraftStatus = scheduledIso ? "scheduled" : "queued";
      const sentAt = scheduledIso ? null : new Date().toISOString();
      await c.env.DB.prepare(
        `UPDATE email_drafts
         SET status = ?, resend_broadcast_id = ?, scheduled_at = ?, sent_at = ?, updated_at = ${NOW_SQL}, updated_by = ?
         WHERE id = ?`,
      )
        .bind(nextStatus, created.id, scheduledIso ?? null, sentAt, c.get("adminEmail"), row.id)
        .run();

      const updated = await findDraftRow(c.env.DB, String(row.id));
      const drafts = (await listDraftRows(c.env.DB)).map(toDraft);
      return c.json({ draft: updated ? toDraft(updated) : null, drafts });
    } catch (err) {
      if (createdId) await deleteBroadcast(c.env, createdId, fetchImpl).catch(() => {});
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not ${scheduledIso ? "schedule" : "send"} broadcast: ${message}` }, status);
    }
  });

  routes.post("/drafts/:id/cancel", async (c) => {
    if (!isMarketingConfigured(c.env)) {
      return c.json({ error: "Resend marketing isn't set up yet." }, 503);
    }

    const row = await findDraftRow(c.env.DB, c.req.param("id"));
    if (!row) return notFound(c, "Email");
    if ((row.status !== "scheduled" && row.status !== "queued") || !row.resend_broadcast_id) {
      return c.json({ error: "Only scheduled or queued broadcasts can be canceled." }, 409);
    }

    try {
      await cancelBroadcast(c.env, row.resend_broadcast_id, fetchImpl);
      if (row.status === "scheduled") {
        // Delete the canceled Resend draft best-effort and revert our D1 row cleanly back to draft so it can be edited/rescheduled.
        await deleteBroadcast(c.env, row.resend_broadcast_id, fetchImpl).catch(() => {});
        await c.env.DB.prepare(
          `UPDATE email_drafts
           SET status = 'draft', resend_broadcast_id = NULL, scheduled_at = NULL, updated_at = ${NOW_SQL}, updated_by = ?
           WHERE id = ?`,
        )
          .bind(c.get("adminEmail"), row.id)
          .run();
      } else {
        await c.env.DB.prepare(`UPDATE email_drafts SET status = 'canceled', updated_at = ${NOW_SQL}, updated_by = ? WHERE id = ?`)
          .bind(c.get("adminEmail"), row.id)
          .run();
      }
    } catch (err) {
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not cancel broadcast: ${message}` }, status);
    }

    const updated = await findDraftRow(c.env.DB, String(row.id));
    const drafts = (await listDraftRows(c.env.DB)).map(toDraft);
    return c.json({ draft: updated ? toDraft(updated) : null, drafts });
  });

  routes.get("/instagram", async (c) => {
    const { instagramHandle } = await loadSiteAndProducts(c.env);
    if (!c.env.IG_TOKEN || !c.env.IG_USER_ID) {
      return c.json({ configured: false, handle: instagramHandle, posts: [] });
    }
    const waitUntil = (p: Promise<unknown>) => {
      try {
        c.executionCtx.waitUntil(p);
      } catch {
        void p;
      }
    };
    const feed = await getFeed({ env: c.env, waitUntil, fetchImpl });
    if ("error" in feed) return c.json({ error: "Could not load Instagram posts right now." }, 502);
    return c.json({ configured: true, handle: instagramHandle, posts: feed.posts.slice(0, 18) });
  });

  routes.post("/instagram-snapshot", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { postId?: unknown } | null;
    const postId = typeof body?.postId === "string" ? body.postId.trim() : "";
    if (!postId) return c.json({ error: "Choose an Instagram post." }, 400);

    const waitUntil = (p: Promise<unknown>) => {
      try {
        c.executionCtx.waitUntil(p);
      } catch {
        void p;
      }
    };
    const [{ instagramHandle }, feed] = await Promise.all([
      loadSiteAndProducts(c.env),
      getFeed({ env: c.env, waitUntil, fetchImpl }),
    ]);
    if ("error" in feed) return c.json({ error: "Could not load Instagram feed." }, 502);
    const post = feed.posts.find((p) => p.id === postId);
    if (!post) return notFound(c, "Instagram post");

    let imgRes: Response;
    try {
      imgRes = await fetchImpl(post.imageUrl);
    } catch {
      return c.json({ error: "Could not download the Instagram thumbnail." }, 502);
    }
    if (!imgRes.ok) return c.json({ error: "Could not download the Instagram thumbnail." }, 502);

    const contentType = (imgRes.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim().toLowerCase();
    const extMap: Record<string, string> = { "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp" };
    const ext = extMap[contentType];
    if (!ext) return c.json({ error: "Unsupported Instagram thumbnail format." }, 400);

    const bytes = new Uint8Array(await imgRes.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 3_000_000) {
      return c.json({ error: "Instagram thumbnail was empty or too large." }, 400);
    }

    const imageKey = `email/ig-${crypto.randomUUID()}.${ext}`;
    await c.env.MEDIA.put(imageKey, bytes, { httpMetadata: { contentType: contentType === "image/jpg" ? "image/jpeg" : contentType } });

    const trimmedCaption = post.caption.replace(/\s+/g, " ").trim();
    const caption = trimmedCaption.length > 220 ? `${trimmedCaption.slice(0, 217).trimEnd()}…` : trimmedCaption;
    const card: EmailInstagramCard = {
      imageKey,
      permalink: post.permalink,
      caption,
      handle: instagramHandle,
      isVideo: post.type === "video",
    };
    return c.json({ card }, 201);
  });

  async function subscribersPayload(env: Env) {
    if (!isMarketingConfigured(env)) {
      return { configured: false, subscribers: [], activeCount: 0, unsubscribedCount: 0, totalCount: 0, truncated: false };
    }
    const { subscribers, truncated } = await listAllSegmentContacts(env, fetchImpl);
    const activeCount = subscribers.filter((s) => !s.unsubscribed).length;
    return {
      configured: true,
      subscribers,
      activeCount,
      unsubscribedCount: subscribers.length - activeCount,
      totalCount: subscribers.length,
      truncated,
    };
  }

  routes.get("/subscribers", async (c) => {
    try {
      return c.json(await subscribersPayload(c.env));
    } catch (err) {
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not load subscribers: ${message}` }, status);
    }
  });

  routes.post("/subscribers", async (c) => {
    if (!isMarketingConfigured(c.env)) {
      return c.json({ error: "Resend marketing isn't set up yet." }, 503);
    }
    const body = await readBody(c, "subscriber", adminSubscriberInputSchema);
    if ("response" in body) return body.response;

    try {
      await subscribeContact(c.env, body.value.email, "admin", fetchImpl);
      return c.json(await subscribersPayload(c.env), 201);
    } catch (err) {
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not add subscriber: ${message}` }, status);
    }
  });

  routes.post("/subscribers/:id/unsubscribe", async (c) => {
    if (!isMarketingConfigured(c.env)) {
      return c.json({ error: "Resend marketing isn't set up yet." }, 503);
    }
    try {
      await setContactUnsubscribed(c.env, c.req.param("id"), true, fetchImpl);
      return c.json(await subscribersPayload(c.env));
    } catch (err) {
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not unsubscribe contact: ${message}` }, status);
    }
  });

  routes.post("/subscribers/:id/resubscribe", async (c) => {
    if (!isMarketingConfigured(c.env)) {
      return c.json({ error: "Resend marketing isn't set up yet." }, 503);
    }
    try {
      await setContactUnsubscribed(c.env, c.req.param("id"), false, fetchImpl);
      return c.json(await subscribersPayload(c.env));
    } catch (err) {
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not re-subscribe contact: ${message}` }, status);
    }
  });

  routes.delete("/subscribers/:id", async (c) => {
    if (!isMarketingConfigured(c.env)) {
      return c.json({ error: "Resend marketing isn't set up yet." }, 503);
    }
    try {
      await deleteContact(c.env, c.req.param("id"), fetchImpl);
      return c.json(await subscribersPayload(c.env));
    } catch (err) {
      const { status, message } = resendErrorStatus(err);
      return c.json({ error: `Could not remove contact: ${message}` }, status);
    }
  });

  return routes;
}
