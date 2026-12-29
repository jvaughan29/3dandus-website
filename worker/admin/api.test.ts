import { beforeEach, describe, expect, it } from "vitest";
import rangePagesMigration from "../../migrations/0008_range_pages.sql?raw";
import type { Env } from "../env";
import { sweepMedia } from "../sweep";
import { createAdminApp } from "./index";
import { createTestDb } from "./test-db";

const ORIGIN = "http://localhost:3000";
const knownMedia = new Set(["products/a/1.webp", "products/a/1.thumb.webp", "products/a/2.webp", "site/hero.webp", "site/story.webp", "site/new.webp"]);

const uploaded: string[] = [];
let env: Env;
let sqlite: ReturnType<typeof createTestDb>["sqlite"];

beforeEach(() => {
  const test = createTestDb();
  sqlite = test.sqlite;
  env = {
    DB: test.db,
    MEDIA: {
      head: async (key: string) => (knownMedia.has(key) ? {} : null),
      put: async (key: string) => {
        knownMedia.add(key);
        uploaded.push(key);
      },
    },
    SITE_URL: "https://shop.example.com",
    DEV_ADMIN_EMAIL: "dev@example.com",
  } as unknown as Env;
});

async function call(path: string, method = "GET", body?: unknown) {
  const res = await createAdminApp().request(
    `http://localhost${path}`,
    {
      method,
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
  return { status: res.status, json: (await res.json()) as any };
}

const colour = (over: object = {}) => ({ name: "Sky Blue", hex: "#87ceeb", hex2: null, ...over });
const product = (over: object = {}) => ({
  slug: "tray",
  name: "Tray",
  type: "normal",
  summary: "",
  description: "",
  priceCents: 2500,
  shippingCents: null,
  sortOrder: 100,
  hidden: false,
  lengthCm: null,
  widthCm: null,
  heightCm: null,
  diameterCm: null,
  dimensionsNote: null,
  printTimeHours: null,
  includes: null,
  careNote: null,
  images: [{ key: "products/a/1.webp", thumbKey: "products/a/1.thumb.webp" }],
  colourIds: ["sky-blue"],
  sizes: [],
  ...over,
});

describe("colours", () => {
  it("creates a colour with a slug from its name, and lists it", async () => {
    const created = await call("/colours", "POST", { colour: colour() });
    expect(created.status).toBe(201);
    expect(created.json.colours[0]).toMatchObject({ id: "sky-blue", name: "Sky Blue", usedBy: [] });
  });

  it("supports two-tone colours but not two identical halves", async () => {
    expect((await call("/colours", "POST", { colour: colour({ hex2: "#ffcc00" }) })).status).toBe(201);
    const same = await call("/colours", "POST", { colour: colour({ name: "Dull", hex2: "#87CEEB" }) });
    expect(same.status).toBe(400);
    expect(same.json.fields.hex2).toBeTruthy();
  });

  it("rejects bad hex values and duplicate names", async () => {
    expect((await call("/colours", "POST", { colour: colour({ hex: "blue" }) })).status).toBe(400);
    await call("/colours", "POST", { colour: colour() });
    const dup = await call("/colours", "POST", { colour: colour({ name: "sky blue", hex: "#000000" }) });
    expect(dup.status).toBe(409);
    expect(dup.json.fields.name).toBeTruthy();
  });

  it("edits a colour but keeps its id, and detects stale edits", async () => {
    const { json } = await call("/colours", "POST", { colour: colour() });
    const { updatedAt } = json.colours[0];
    const edited = await call("/colours/sky-blue", "PUT", { colour: colour({ name: "Sky", hex: "#000011" }), updatedAt });
    expect(edited.status).toBe(200);
    expect(edited.json.colours[0]).toMatchObject({ id: "sky-blue", name: "Sky", hex: "#000011" });
    const old = await call("/colours/sky-blue", "PUT", { colour: colour(), updatedAt: "2000-01-01T00:00:00.000Z" });
    expect(old.status).toBe(409);
    expect(old.json.code).toBe("conflict");
  });

  it("won't delete a colour that products use", async () => {
    await call("/colours", "POST", { colour: colour() });
    await call("/products", "POST", { product: product() });
    const blocked = await call("/colours/sky-blue", "DELETE");
    expect(blocked.status).toBe(409);
    expect(blocked.json.error).toContain("Tray");
    await call("/products/tray", "DELETE");
    expect((await call("/colours/sky-blue", "DELETE")).status).toBe(200);
  });
});

describe("products", () => {
  beforeEach(async () => {
    await call("/colours", "POST", { colour: colour() });
  });

  it("creates and reads back a product with colours and sizes", async () => {
    const created = await call("/products", "POST", {
      product: product({
        sizes: [
          { id: "large", name: "Large", priceCents: 3000, heightCm: 21, printTimeHours: 5 },
          { id: "small", name: "Small", priceCents: 2000, heightCm: null, printTimeHours: null },
        ],
      }),
    });
    expect(created.status).toBe(201);
    expect(created.json.product.priceCents).toBe(2000);
    expect(created.json.product.sizes.map((s: any) => s.id)).toEqual(["large", "small"]);
    expect((await call("/products/tray")).json.product.colourIds).toEqual(["sky-blue"]);
  });

  it("requires at least one colour", async () => {
    const res = await call("/products", "POST", { product: product({ colourIds: [] }) });
    expect(res.status).toBe(400);
    expect(res.json.fields.colourIds).toBeTruthy();
  });

  it("refuses unknown colours, missing images and visible products without images", async () => {
    const colourBad = await call("/products", "POST", { product: product({ colourIds: ["nope"] }) });
    expect(colourBad.status).toBe(400);
    expect(colourBad.json.fields["colourIds.0"]).toBeTruthy();

    const missing = await call("/products", "POST", { product: product({ images: [{ key: "gone.webp", thumbKey: null }] }) });
    expect(missing.json.fields.images).toBeTruthy();

    const none = await call("/products", "POST", { product: product({ images: [] }) });
    expect(none.json.fields.images).toBeTruthy();
    expect((await call("/products", "POST", { product: product({ images: [], hidden: true }) })).status).toBe(201);
  });

  it("refuses duplicate slugs, bad slugs and duplicate size ids", async () => {
    await call("/products", "POST", { product: product() });
    expect((await call("/products", "POST", { product: product() })).status).toBe(409);
    expect((await call("/products", "POST", { product: product({ slug: "Bad Slug" }) })).status).toBe(400);
    const size = { id: "a", name: "A", priceCents: 100, heightCm: null, printTimeHours: null };
    expect((await call("/products", "POST", { product: product({ slug: "two", sizes: [size, size] }) })).status).toBe(400);
  });

  it("replaces children on update, ignores a changed slug, and detects stale edits", async () => {
    const { json } = await call("/products", "POST", {
      product: product({ images: [{ key: "products/a/1.webp", thumbKey: null }, { key: "products/a/2.webp", thumbKey: null }] }),
    });
    const { updatedAt } = json.product;
    const updated = await call("/products/tray", "PUT", {
      product: product({ slug: "other", name: "Tray v2", images: [{ key: "products/a/2.webp", thumbKey: null }] }),
      updatedAt,
    });
    expect(updated.status).toBe(200);
    expect(updated.json.product).toMatchObject({ slug: "tray", name: "Tray v2" });
    expect(updated.json.product.images).toEqual([{ key: "products/a/2.webp", thumbKey: null }]);
    expect((await call("/products/tray", "PUT", { product: product(), updatedAt: "2000-01-01T00:00:00.000Z" })).status).toBe(409);
  });

  it("deletes a product and its rows", async () => {
    await call("/products", "POST", { product: product() });
    expect((await call("/products/tray", "DELETE")).status).toBe(200);
    expect((await call("/products/tray")).status).toBe(404);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM product_images").all()[0].n).toBe(0);
  });
});

const site = () => ({
  name: "Shop",
  tagline: "Tagline",
  description: "Description",
  url: "https://shop.example.com",
  contactEmail: "hi@shop.example.com",
  announcement: "",
  acceptingOrders: true,
  pausedMessage: "",
  leadTime: "Soon",
  shippingFlat: 10,
  nav: [{ label: "About", href: "/about" }],
  footerLinks: [],
  social: [],
  seasonal: { keyword: "Christmas", intro: "" },
  shop: { intro: "" },
  instagram: { intro: "", handle: "shop" },
  hero: { title: "Hello", subtitle: "", image: "site/hero.webp" },
  home: {
    range: "seasonal",
    everydayHeading: "Core",
    seasonalHeading: "Seasonal",
    seasonalPageHeading: "{keyword}",
    storyHeading: "Story",
    storyBody: "Body",
    storyCtaLabel: "More",
    storyCtaHref: "/about",
    storyImage: "site/story.webp",
  },
  about: {
    storyLabel: "Story",
    storyHeading: "Heading",
    storyBody: "Body",
    storyImage: "site/story.webp",
    quote: ["Quote"],
    aboutLabel: "About",
    aboutHeading: "Heading",
    aboutBody: "Body",
    whatWeDoLabel: "What",
    whatWeDo: [{ title: "T", body: "B" }],
  },
});

describe("site settings", () => {
  beforeEach(() => {
    sqlite.prepare("INSERT INTO site_settings (id, data) VALUES (1, ?)").all(JSON.stringify(site()));
  });

  it("reads and saves the settings", async () => {
    const got = await call("/site");
    expect(got.json.site.name).toBe("Shop");
    const saved = await call("/site", "PUT", { site: { ...site(), name: "New name" }, updatedAt: got.json.updatedAt });
    expect(saved.status).toBe(200);
    expect(saved.json.site.name).toBe("New name");
    expect(saved.json.updatedBy).toBe("dev@example.com");
  });

  it("validates fields and detects stale edits", async () => {
    const { json } = await call("/site");
    const bad = await call("/site", "PUT", { site: { ...site(), contactEmail: "nope", nav: [{ label: "X", href: "javascript:1" }] }, updatedAt: json.updatedAt });
    expect(bad.status).toBe(400);
    expect(bad.json.fields.contactEmail).toBeTruthy();
    expect(bad.json.fields["nav.0.href"]).toBeTruthy();
    expect((await call("/site", "PUT", { site: site(), updatedAt: "2000-01-01T00:00:00.000Z" })).status).toBe(409);
  });

  it("refuses an image that isn't in storage", async () => {
    const { json } = await call("/site");
    const s = site();
    s.hero.image = "site/missing.webp";
    expect((await call("/site", "PUT", { site: s, updatedAt: json.updatedAt })).status).toBe(400);
  });

  it("validates range pages and configurable links", async () => {
    const { json } = await call("/site");

    const bothOff = await call("/site", "PUT", {
      site: { ...site(), rangePages: { coreEnabled: false, seasonalEnabled: false } },
      updatedAt: json.updatedAt,
    });
    expect(bothOff.status).toBe(400);
    expect(bothOff.json.fields["rangePages.coreEnabled"]).toBeTruthy();

    const hiddenHome = await call("/site", "PUT", {
      site: { ...site(), rangePages: { coreEnabled: true, seasonalEnabled: false }, home: { ...site().home, range: "seasonal" } },
      updatedAt: json.updatedAt,
    });
    expect(hiddenHome.status).toBe(400);
    expect(hiddenHome.json.fields["home.range"]).toBeTruthy();

    const badNav = await call("/site", "PUT", {
      site: {
        ...site(),
        nav: [
          { label: "Core", href: "/products" },
          { label: "Core abs", href: "https://shop.example.com/products/" },
          { label: "Core page", href: "/core" },
          { label: "Seasonal", href: "https://shop.example.com/seasonal" },
        ],
      },
      updatedAt: json.updatedAt,
    });
    expect(badNav.status).toBe(400);
    expect(badNav.json.fields["nav.0.href"]).toBe("The Core collection page is now at /core.");
    expect(badNav.json.fields["nav.1.href"]).toBe("The Core collection page is now at /core.");
    expect(badNav.json.fields["nav.2.href"]).toBeTruthy();
    expect(badNav.json.fields["nav.3.href"]).toBeTruthy();

    const badLinks = await call("/site", "PUT", {
      site: {
        ...site(),
        rangePages: { coreEnabled: true, seasonalEnabled: false },
        home: { ...site().home, range: "normal", storyCtaHref: "/seasonal" },
        footerLinks: [{ label: "Old", href: "/products" }, { label: "Seasonal", href: "/seasonal" }],
      },
      updatedAt: json.updatedAt,
    });
    expect(badLinks.status).toBe(400);
    expect(badLinks.json.fields["home.storyCtaHref"]).toBeTruthy();
    expect(badLinks.json.fields["footerLinks.0.href"]).toBe("The Core collection page is now at /core.");
    expect(badLinks.json.fields["footerLinks.1.href"]).toBeTruthy();
  });

  it("allows disabling a range even while it has visible products", async () => {
    await call("/colours", "POST", { colour: colour() });
    const created = await call("/products", "POST", { product: product({ type: "seasonal", hidden: false }) });
    expect(created.status).toBe(201);

    const { json } = await call("/site");
    const saved = await call("/site", "PUT", {
      site: { ...site(), rangePages: { coreEnabled: true, seasonalEnabled: false }, home: { ...site().home, range: "normal" } },
      updatedAt: json.updatedAt,
    });
    expect(saved.status).toBe(200);
    expect(saved.json.site.rangePages).toEqual({ coreEnabled: true, seasonalEnabled: false });
  });

  it("returns raw stored site settings instead of 500 if a legacy link is invalid", async () => {
    sqlite.prepare("UPDATE site_settings SET data = ? WHERE id = 1").run(
      JSON.stringify({ ...site(), nav: [{ label: "Old", href: "/products" }] }),
    );
    const got = await call("/site");
    expect(got.status).toBe(200);
    expect(got.json.site.nav).toEqual([{ label: "Old", href: "/products" }]);
  });

  it("migrates legacy site settings and removes /products nav entries", () => {
    const legacy = site();
    legacy.nav = [
      { label: "Core", href: "/products" },
      { label: "Core abs", href: "https://shop.example.com/products/" },
      { label: "About", href: "/about" },
    ];
    sqlite.prepare("UPDATE site_settings SET data = ? WHERE id = 1").run(JSON.stringify(legacy));
    sqlite.exec(rangePagesMigration);
    const row = sqlite.prepare("SELECT data FROM site_settings WHERE id = 1").get() as { data: string };
    const migrated = JSON.parse(row.data);
    expect(migrated.rangePages).toEqual({ coreEnabled: true, seasonalEnabled: true });
    expect(migrated.home.showRangeButtons).toBe(true);
    expect(migrated.nav).toEqual([{ label: "About", href: "/about" }]);
  });
});

function webp(width: number, height: number) {
  const b = new Uint8Array(40);
  const text = (at: number, t: string) => b.set([...t].map((ch) => ch.charCodeAt(0)), at);
  text(0, "RIFF");
  text(8, "WEBP");
  text(12, "VP8X");
  b.set([(width - 1) & 255, ((width - 1) >> 8) & 255, 0, (height - 1) & 255, ((height - 1) >> 8) & 255, 0], 24);
  return b;
}

function jpeg(width: number, height: number) {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9,
  ]);
}

async function upload(slot: string, body: BodyInit, type = "image/webp") {
  const res = await createAdminApp().request(
    `http://localhost/media?slot=${slot}`,
    { method: "POST", headers: { origin: ORIGIN, "content-type": type }, body },
    env,
  );
  return { status: res.status, json: (await res.json()) as any };
}

describe("image uploads", () => {
  it("stores a correctly shaped WebP and returns its key", async () => {
    const res = await upload("product", webp(1200, 1200));
    expect(res.status).toBe(201);
    expect(res.json.key).toMatch(/^products\/[0-9a-f-]+\.webp$/);
    expect(uploaded).toContain(res.json.key);
    expect((await upload("product-thumb", webp(600, 600))).json.key).toMatch(/\.thumb\.webp$/);
    expect((await upload("hero", webp(1600, 900))).status).toBe(201);
  });

  it("accepts JPEG too, with the same shape checks", async () => {
    const ok = await upload("product", jpeg(1200, 1200), "image/jpeg");
    expect(ok.status).toBe(201);
    expect(ok.json.key).toMatch(/\.jpg$/);
    expect((await upload("product-thumb", jpeg(600, 600), "image/jpeg")).json.key).toMatch(/\.thumb\.jpg$/);
    expect((await upload("product", jpeg(1200, 900), "image/jpeg")).status).toBe(400);
    expect((await upload("product", webp(1200, 1200), "image/jpeg")).status).toBe(400);
  });

  it("refuses the wrong shape, size, format or slot", async () => {
    expect((await upload("product", webp(1200, 900))).status).toBe(400);
    expect((await upload("product", webp(100, 100))).status).toBe(400);
    expect((await upload("product", webp(2400, 2400))).status).toBe(400);
    expect((await upload("product", new Uint8Array([1, 2, 3, 4]))).status).toBe(400);
    expect((await upload("product", webp(1200, 1200), "image/png")).status).toBe(415);
    expect((await upload("nope", webp(1200, 1200))).status).toBe(400);
    expect((await upload("product-thumb", new Uint8Array(300_000))).status).toBe(413);
  });
});

function addOrder(id: string, over: Record<string, unknown> = {}) {
  const row = {
    status: "paid",
    paid_at: "2026-12-01T01:00:00.000Z",
    email: "sam@example.com",
    customer_name: "Sam Smith",
    shipping_address: JSON.stringify({ name: "Sam Smith", address: { line1: "1 High St", city: "Carlton", state: "VIC", postal_code: "3053", country: "AU" } }),
    ...over,
  };
  sqlite
    .prepare("INSERT INTO orders (id, status, paid_at, email, customer_name, shipping_address, subtotal_cents, shipping_cents, total_cents) VALUES (?, ?, ?, ?, ?, ?, 2500, 1000, 3500)")
    .run(id, row.status, row.paid_at, row.email, row.customer_name, row.shipping_address);
  sqlite
    .prepare("INSERT INTO order_items (order_id, product_slug, product_name, colour, size, quantity, unit_price_cents) VALUES (?, 'tray', 'Tray', 'Sky Blue', 'Large', 1, 2500)")
    .run(id);
}

describe("orders", () => {
  it("lists paid orders only, newest first, with items and address lines", async () => {
    addOrder("old", { paid_at: "2026-11-01T01:00:00.000Z" });
    addOrder("new");
    addOrder("abandoned", { status: "pending", paid_at: null });
    const { json } = await call("/orders");
    expect(json.orders.map((o: any) => o.id)).toEqual(["new", "old"]);
    expect(json.orders[0]).toMatchObject({
      name: "Sam Smith",
      address: ["Sam Smith", "1 High St", "Carlton VIC 3053", "AU"],
      shipped: false,
      totalCents: 3500,
      items: [{ productName: "Tray", colour: "Sky Blue", size: "Large", quantity: 1, unitPriceCents: 2500 }],
    });
  });

  it("marks an order shipped with a tracking number, and undoes it", async () => {
    addOrder("o1");
    const shipped = await call("/orders/o1/shipping", "PUT", { shipping: { shipped: true, trackingNumber: " AP123 " } });
    expect(shipped.status).toBe(200);
    expect(shipped.json.order).toMatchObject({ shipped: true, trackingNumber: "AP123" });
    const firstStamp = shipped.json.order.shippedAt;
    expect(firstStamp).toBeTruthy();

    const edited = await call("/orders/o1/shipping", "PUT", { shipping: { shipped: true, trackingNumber: "AP999" } });
    expect(edited.json.order).toMatchObject({ trackingNumber: "AP999", shippedAt: firstStamp });

    const undone = await call("/orders/o1/shipping", "PUT", { shipping: { shipped: false, trackingNumber: "AP999" } });
    expect(undone.json.order).toMatchObject({ shipped: false, trackingNumber: null, shippedAt: null });
  });

  it("allows shipping without a tracking number", async () => {
    addOrder("o1");
    const res = await call("/orders/o1/shipping", "PUT", { shipping: { shipped: true, trackingNumber: "" } });
    expect(res.json.order).toMatchObject({ shipped: true, trackingNumber: null });
  });

  it("returns 404 for unknown or unpaid orders and rejects bad input", async () => {
    addOrder("pending-one", { status: "pending", paid_at: null });
    expect((await call("/orders/nope")).status).toBe(404);
    expect((await call("/orders/pending-one")).status).toBe(404);
    expect((await call("/orders/nope/shipping", "PUT", { shipping: { shipped: true } })).status).toBe(404);
    addOrder("o1");
    expect((await call("/orders/o1/shipping", "PUT", { shipping: { shipped: "yes" } })).status).toBe(400);
  });
});

describe("unpublished-change tracking", () => {
  const changedAt = () => (sqlite.prepare("SELECT changed_at FROM publish_state WHERE id = 1").get() as { changed_at: string }).changed_at;
  const reset = () => sqlite.prepare("UPDATE publish_state SET changed_at = '2000-01-01T00:00:00.000Z'").run();

  it("moves forward on successful content edits only", async () => {
    reset();
    await call("/colours");
    expect(changedAt()).toBe("2000-01-01T00:00:00.000Z");

    expect((await call("/colours", "POST", { colour: { name: "", hex: "nope" } })).status).toBe(400);
    expect(changedAt()).toBe("2000-01-01T00:00:00.000Z");

    expect((await call("/colours", "POST", { colour: colour() })).status).toBe(201);
    expect(changedAt()).not.toBe("2000-01-01T00:00:00.000Z");
  });

  it("is not moved by order changes", async () => {
    addOrder("o1");
    reset();
    await call("/orders/o1/shipping", "PUT", { shipping: { shipped: true, trackingNumber: null } });
    expect(changedAt()).toBe("2000-01-01T00:00:00.000Z");
  });
});

describe("publishing", () => {
  type Run = { status: string; conclusion: string | null; created_at: string; html_url: string };
  function githubStub(runs: Run[], dispatchStatus = 204) {
    const calls: { url: string; method: string; body?: string }[] = [];
    const fetcher = (async (url: string, init: RequestInit = {}) => {
      calls.push({ url, method: init.method ?? "GET", body: init.body as string | undefined });
      if (url.includes("/dispatches")) return new Response(null, { status: dispatchStatus });
      return Response.json({ workflow_runs: runs });
    }) as unknown as typeof fetch;
    return { fetcher, calls };
  }
  async function publish(path: string, method: string, fetcher?: typeof fetch) {
    const res = await createAdminApp({ fetchGithub: fetcher }).request(`http://localhost${path}`, { method, headers: { origin: ORIGIN } }, env);
    return { status: res.status, json: (await res.json()) as any };
  }
  const configure = () => Object.assign(env, { PUBLISH_GITHUB_TOKEN: "t0ken", PUBLISH_REPO: "owner/repo" });

  it("reports unconfigured publishing and refuses to publish", async () => {
    const got = await publish("/publish", "GET");
    expect(got.json).toMatchObject({ configured: false, phase: "idle", pending: true });
    expect((await publish("/publish", "POST")).status).toBe(503);
  });

  it("dispatches the workflow and reports it as running", async () => {
    configure();
    const { fetcher, calls } = githubStub([]);
    const res = await publish("/publish", "POST", fetcher);
    expect(res.status).toBe(202);
    expect(res.json.phase).toBe("running");
    const dispatch = calls.find((c) => c.url.includes("/dispatches"))!;
    expect(dispatch.url).toBe("https://api.github.com/repos/owner/repo/actions/workflows/publish.yml/dispatches");
    expect(JSON.parse(dispatch.body!)).toEqual({ ref: "main" });
    expect((await publish("/publish", "POST", fetcher)).status).toBe(409);
  });

  it("follows the run to success or failure", async () => {
    configure();
    await publish("/publish", "POST", githubStub([]).fetcher);
    const created = new Date().toISOString();
    const run = (status: string, conclusion: string | null) => ({ status, conclusion, created_at: created, html_url: "https://github.com/owner/repo/actions/runs/1" });

    expect((await publish("/publish", "GET", githubStub([run("in_progress", null)]).fetcher)).json).toMatchObject({ phase: "running" });
    expect((await publish("/publish", "GET", githubStub([run("completed", "success")]).fetcher)).json).toMatchObject({ phase: "idle" });
    expect((await publish("/publish", "GET", githubStub([run("completed", "failure")]).fetcher)).json).toMatchObject({
      phase: "failed",
      runUrl: "https://github.com/owner/repo/actions/runs/1",
    });
  });

  it("reports a refused dispatch without recording a request", async () => {
    configure();
    const res = await publish("/publish", "POST", githubStub([], 404).fetcher);
    expect(res.status).toBe(502);
    expect(sqlite.prepare("SELECT requested_at FROM publish_state").get()).toEqual({ requested_at: null });
  });
});

describe("media sweep", () => {
  const DAY = 24 * 60 * 60_000;
  const now = Date.parse("2026-12-20T00:00:00Z");
  const object = (key: string, ageDays: number) => ({ key, uploaded: new Date(now - ageDays * DAY) });

  it("deletes old unreferenced images and keeps everything else", async () => {
    sqlite.prepare("INSERT INTO site_settings (id, data) VALUES (1, ?)").run(JSON.stringify(site()));
    await call("/colours", "POST", { colour: colour() });
    await call("/products", "POST", { product: product() });
    sqlite.prepare("UPDATE publish_state SET published_keys = ?").run(JSON.stringify(["products/live/old.webp"]));

    const stored = [
      object("site/hero.webp", 90),
      object("products/a/1.webp", 90),
      object("products/a/1.thumb.webp", 90),
      object("products/live/old.webp", 90),
      object("products/orphan.webp", 90),
      object("products/fresh-upload.webp", 0.2),
    ];
    const deleted: string[] = [];
    const bucket = {
      list: async () => ({ objects: stored, truncated: false }),
      delete: async (keys: string[]) => void deleted.push(...keys),
    };
    const result = await sweepMedia({ DB: env.DB, MEDIA: bucket as unknown as R2Bucket }, now);
    expect(result).toEqual({ deleted: 1 });
    expect(deleted).toEqual(["products/orphan.webp"]);
  });

  it("does nothing when the site settings can't be read", async () => {
    const deleted: string[] = [];
    const bucket = { list: async () => ({ objects: [object("x.webp", 90)], truncated: false }), delete: async (k: string[]) => void deleted.push(...k) };
    expect(await sweepMedia({ DB: env.DB, MEDIA: bucket as unknown as R2Bucket }, now)).toEqual({ skipped: "site settings are missing or invalid" });
    expect(deleted).toEqual([]);
  });
});
