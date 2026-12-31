import { beforeEach, describe, expect, it } from "vitest";
import type { Env } from "../env";
import { sweepMedia } from "../sweep";
import { createAdminApp } from "./index";
import { createTestDb } from "./test-db";

const ORIGIN = "http://localhost:3000";

let env: Env;
let sqlite: ReturnType<typeof createTestDb>["sqlite"];
let mediaKeys: Set<string>;
let deletedMedia: string[];

function seedSite() {
  sqlite
    .prepare("INSERT INTO site_settings (id, data, updated_by) VALUES (1, ?, 'seed')")
    .run(
      JSON.stringify({
        name: "3D&US",
        tagline: "Decor",
        description: "Studio",
        url: "https://3dandus.com.au",
        contactEmail: "contact@3dandus.com.au",
        announcement: "",
        acceptingOrders: true,
        pausedMessage: "",
        leadTime: "48h",
        shippingFlat: 10,
        rangePages: { coreEnabled: true, seasonalEnabled: true },
        nav: [],
        footerLinks: [],
        social: [],
        seasonal: { keyword: "Christmas", intro: "" },
        shop: { intro: "" },
        instagram: { intro: "", handle: "3d_and_us" },
        newsletter: { enabled: true, heading: "Updates", intro: "No spam" },
        hero: { title: "Hi", subtitle: "", image: "site/hero.webp" },
        home: {
          range: "seasonal",
          showRangeButtons: true,
          everydayHeading: "Core",
          seasonalHeading: "Seasonal",
          seasonalPageHeading: "Season is {keyword}",
          storyHeading: "Story",
          storyBody: "Body",
          storyCtaLabel: "About",
          storyCtaHref: "/about",
          storyImage: "site/story.webp",
        },
        about: {
          storyLabel: "Story",
          storyHeading: "Story",
          storyBody: "Body",
          storyImage: "site/story.webp",
          quote: ["Quote"],
          aboutLabel: "About",
          aboutHeading: "About",
          aboutBody: "Body",
          whatWeDoLabel: "What",
          whatWeDo: [{ title: "A", body: "B" }],
        },
      }),
    );
}

beforeEach(() => {
  const test = createTestDb();
  sqlite = test.sqlite;
  seedSite();
  mediaKeys = new Set(["site/hero.webp", "site/story.webp", "email/banner.jpg"]);
  deletedMedia = [];
  env = {
    DB: test.db,
    MEDIA: {
      head: async (key: string) => (mediaKeys.has(key) ? {} : null),
      put: async (key: string) => {
        mediaKeys.add(key);
      },
      list: async () => ({
        objects: [...mediaKeys].map((key) => ({ key, uploaded: new Date("2025-01-01T00:00:00Z") })),
        truncated: false,
      }),
      delete: async (keys: string[]) => {
        for (const k of keys) {
          mediaKeys.delete(k);
          deletedMedia.push(k);
        }
      },
    },
    SITE_URL: "https://3dandus.com.au",
    EMAIL_FROM: "3D&US <noreply@3dandus.com.au>",
    MARKETING_EMAIL_FROM: "3D&US <hello@3dandus.com.au>",
    OWNER_EMAIL: "contact@3dandus.com.au",
    RESEND_API_KEY: "re_test",
    RESEND_SEGMENT_ID: "seg_123",
    IG_USER_ID: "17841",
    IG_TOKEN: "ig_tok",
    DEV_ADMIN_EMAIL: "admin@3dandus.com.au",
  } as unknown as Env;
});

async function call(path: string, method = "GET", body?: unknown, fetchResend?: typeof fetch) {
  const res = await createAdminApp({ fetchResend }).request(
    `http://localhost/emails${path}`,
    {
      method,
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
  return { status: res.status, json: (await res.json()) as any };
}

const sampleDraft = (over: object = {}) => ({
  subject: "Christmas range is live",
  previewText: "Fresh seasonal pieces",
  heroImageKey: "email/banner.jpg",
  bodyMarkdown: "Hello everyone, new pieces are out!",
  productSlugs: [],
  ctaLabel: "Shop now",
  ctaUrl: "/seasonal",
  ...over,
});

describe("admin emails", () => {
  it("creates, updates, duplicates, and deletes drafts while protecting media in sweepMedia", async () => {
    const created = await call("/drafts", "POST", { draft: sampleDraft() });
    expect(created.status).toBe(201);
    const id = created.json.draft.id;
    expect(created.json.draft).toMatchObject({ subject: "Christmas range is live", status: "draft", heroImageKey: "email/banner.jpg" });

    // sweepMedia keeps the email draft hero image.
    const kept = await sweepMedia(env, Date.parse("2026-12-31T00:00:00Z"));
    expect(kept).toEqual({ deleted: 0 });
    expect(mediaKeys.has("email/banner.jpg")).toBe(true);

    // Rejects stale updates.
    const staleRes = await call(`/drafts/${id}`, "PUT", { draft: sampleDraft({ subject: "Updated" }), updatedAt: "2000-01-01T00:00:00.000Z" });
    expect(staleRes.status).toBe(409);

    // Updates with current updatedAt.
    const updated = await call(`/drafts/${id}`, "PUT", { draft: sampleDraft({ subject: "Updated" }), updatedAt: created.json.draft.updatedAt });
    expect(updated.status).toBe(200);
    expect(updated.json.draft.subject).toBe("Updated");

    // Duplicates into a new draft.
    const dup = await call(`/drafts/${id}/duplicate`, "POST");
    expect(dup.status).toBe(201);
    expect(dup.json.draft.subject).toBe("Updated (copy)");
    expect(dup.json.drafts).toHaveLength(2);

    // Deleting both drafts lets sweepMedia reclaim the now-unreferenced email image.
    expect((await call(`/drafts/${id}`, "DELETE")).status).toBe(200);
    expect((await call(`/drafts/${dup.json.draft.id}`, "DELETE")).status).toBe(200);
    const swept = await sweepMedia(env, Date.parse("2026-12-31T00:00:00Z"));
    expect(swept).toEqual({ deleted: 1 });
    expect(deletedMedia).toEqual(["email/banner.jpg"]);
  });

  it("sends a test email to the signed-in admin using MARKETING_EMAIL_FROM and OWNER_EMAIL reply_to", async () => {
    const sent: any[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      sent.push({ url: String(input), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ id: "em_1" }), { status: 200 });
    };

    const { json } = await call("/drafts", "POST", { draft: sampleDraft() });
    const res = await call(`/drafts/${json.draft.id}/test`, "POST", undefined, mockFetch);
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ ok: true, sentTo: "admin@3dandus.com.au", simulated: false });
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://api.resend.com/emails");
    expect(sent[0].body).toMatchObject({
      from: "3D&US <hello@3dandus.com.au>",
      to: ["admin@3dandus.com.au"],
      reply_to: "contact@3dandus.com.au",
      subject: "[Test] Christmas range is live",
    });
  });

  it("schedules a broadcast, syncs live sent status, and cancels a scheduled broadcast back to draft", async () => {
    const calls: { url: string; method?: string; body?: any }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ url, method: init?.method, body });
      if (url.endsWith("/broadcasts") && init?.method === "POST") {
        return new Response(JSON.stringify({ id: "bc_42" }), { status: 201 });
      }
      if (url.endsWith("/broadcasts/bc_42/send")) {
        return new Response(JSON.stringify({ id: "bc_42", status: "scheduled" }), { status: 200 });
      }
      if (url.endsWith("/broadcasts/bc_42/cancel")) {
        return new Response(JSON.stringify({ id: "bc_42" }), { status: 200 });
      }
      if (url.endsWith("/broadcasts/bc_42") && init?.method === "DELETE") {
        return new Response(JSON.stringify({ id: "bc_42", deleted: true }), { status: 200 });
      }
      if (url.endsWith("/broadcasts/bc_42")) {
        return new Response(JSON.stringify({ id: "bc_42", status: "sent", sent_at: "2027-01-02T00:00:00.000Z" }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    };

    const { json } = await call("/drafts", "POST", { draft: sampleDraft() });
    const id = json.draft.id;
    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    const scheduled = await call(`/drafts/${id}/send`, "POST", { scheduledAt: futureIso }, mockFetch);
    expect(scheduled.status).toBe(200);
    expect(scheduled.json.draft).toMatchObject({ status: "scheduled", resendBroadcastId: "bc_42", scheduledAt: futureIso });
    expect(calls[0].body).toMatchObject({
      segment_id: "seg_123",
      from: "3D&US <hello@3dandus.com.au>",
      reply_to: "contact@3dandus.com.au",
      subject: "Christmas range is live",
    });
    expect(calls[1].body).toEqual({ scheduled_at: futureIso });

    // Editing or deleting a scheduled broadcast is blocked.
    expect((await call(`/drafts/${id}`, "PUT", { draft: sampleDraft({ subject: "Nope" }) })).status).toBe(409);
    expect((await call(`/drafts/${id}`, "DELETE")).status).toBe(409);

    // Canceling a scheduled broadcast reverts it back to an editable draft.
    const canceled = await call(`/drafts/${id}/cancel`, "POST", undefined, mockFetch);
    expect(canceled.status).toBe(200);
    expect(canceled.json.draft).toMatchObject({ status: "draft", resendBroadcastId: null, scheduledAt: null });

    // Reschedule, then GET / syncs status -> sent from Resend.
    await call(`/drafts/${id}/send`, "POST", { scheduledAt: futureIso }, mockFetch);
    const listed = await call("", "GET", undefined, mockFetch);
    expect(listed.status).toBe(200);
    expect(listed.json.drafts[0]).toMatchObject({ id, status: "sent", sentAt: "2027-01-02T00:00:00.000Z" });
  });

  it("cleans up the Resend draft if send fails", async () => {
    const deleted: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/broadcasts") && init?.method === "POST") {
        return new Response(JSON.stringify({ id: "bc_orphan" }), { status: 201 });
      }
      if (url.endsWith("/send")) {
        return new Response(JSON.stringify({ message: "Boom" }), { status: 500 });
      }
      if (url.endsWith("/bc_orphan") && init?.method === "DELETE") {
        deleted.push(url);
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    };

    const { json } = await call("/drafts", "POST", { draft: sampleDraft() });
    const failed = await call(`/drafts/${json.draft.id}/send`, "POST", {}, mockFetch);
    expect(failed.status).toBe(502);
    expect(deleted).toEqual(["https://api.resend.com/broadcasts/bc_orphan"]);
  });

  it("lists, adds, unsubscribes, re-subscribes, and deletes Resend subscribers", async () => {
    const contacts = new Map<string, { id: string; email: string; unsubscribed: boolean; created_at: string }>([
      ["c_1", { id: "c_1", email: "alice@example.com", unsubscribed: false, created_at: "2026-12-01T00:00:00Z" }],
      ["c_2", { id: "c_2", email: "bob@example.com", unsubscribed: true, created_at: "2026-12-02T00:00:00Z" }],
    ]);

    const mockFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === "/contacts" && (!init?.method || init.method === "GET")) {
        return new Response(JSON.stringify({ data: [...contacts.values()], has_more: false }), { status: 200 });
      }
      if (url.pathname === "/contacts" && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        const id = `c_${contacts.size + 1}`;
        contacts.set(id, { id, email: body.email, unsubscribed: false, created_at: "2026-12-30T00:00:00Z" });
        return new Response(JSON.stringify({ id }), { status: 201 });
      }
      if (url.pathname.startsWith("/contacts/") && init?.method === "PATCH") {
        const id = decodeURIComponent(url.pathname.slice("/contacts/".length));
        const body = JSON.parse(String(init.body));
        const existing = contacts.get(id);
        if (existing) existing.unsubscribed = Boolean(body.unsubscribed);
        return new Response(JSON.stringify({ id }), { status: 200 });
      }
      if (url.pathname.startsWith("/contacts/") && init?.method === "DELETE") {
        const id = decodeURIComponent(url.pathname.slice("/contacts/".length));
        contacts.delete(id);
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    };

    const list = await call("/subscribers", "GET", undefined, mockFetch);
    expect(list.status).toBe(200);
    expect(list.json).toMatchObject({ configured: true, activeCount: 1, unsubscribedCount: 1, totalCount: 2 });

    const added = await call("/subscribers", "POST", { subscriber: { email: "new@example.com" } }, mockFetch);
    expect(added.status).toBe(201);
    expect(added.json.activeCount).toBe(2);

    const unsub = await call("/subscribers/c_1/unsubscribe", "POST", undefined, mockFetch);
    expect(unsub.json.activeCount).toBe(1);

    const resub = await call("/subscribers/c_1/resubscribe", "POST", undefined, mockFetch);
    expect(resub.json.activeCount).toBe(2);

    const removed = await call("/subscribers/c_2", "DELETE", undefined, mockFetch);
    expect(removed.json.totalCount).toBe(2);
  });

  it("snapshots an Instagram post thumbnail to R2, saves it on a draft, and protects it in sweepMedia", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("graph.facebook.com")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "ig_1",
                media_type: "VIDEO",
                media_url: "https://cdn.example/video.mp4",
                thumbnail_url: "https://cdn.example/thumb.jpg",
                permalink: "https://www.instagram.com/reel/XYZ/",
                caption: "Printing a festive tree!",
                timestamp: "2026-12-20T00:00:00Z",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url === "https://cdn.example/thumb.jpg") {
        return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), {
          status: 200,
          headers: { "content-type": "image/jpeg" },
        });
      }
      return new Response("{}", { status: 404 });
    };

    const feed = await call("/instagram", "GET", undefined, mockFetch);
    expect(feed.status).toBe(200);
    expect(feed.json).toMatchObject({ configured: true, handle: "3d_and_us" });
    expect(feed.json.posts).toHaveLength(1);

    const snap = await call("/instagram-snapshot", "POST", { postId: "ig_1" }, mockFetch);
    expect(snap.status).toBe(201);
    expect(snap.json.card).toMatchObject({
      permalink: "https://www.instagram.com/reel/XYZ/",
      caption: "Printing a festive tree!",
      handle: "3d_and_us",
      isVideo: true,
    });
    const igKey = snap.json.card.imageKey as string;
    expect(igKey).toMatch(/^email\/ig-.*\.jpg$/);
    expect(mediaKeys.has(igKey)).toBe(true);

    const saved = await call("/drafts", "POST", { draft: sampleDraft({ heroImageKey: null, instagramCard: snap.json.card }) });
    expect(saved.status).toBe(201);
    expect(saved.json.draft.instagramCard.imageKey).toBe(igKey);

    // sweepMedia preserves the snapshotted Instagram thumbnail while referenced by the draft.
    await sweepMedia(env, Date.parse("2026-12-31T00:00:00Z"));
    expect(mediaKeys.has(igKey)).toBe(true);
  });
});
