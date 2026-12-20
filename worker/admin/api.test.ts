import { beforeEach, describe, expect, it } from "vitest";
import type { Env } from "../env";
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
  colourIds: [],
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
    await call("/products", "POST", { product: product({ colourIds: ["sky-blue"] }) });
    const blocked = await call("/colours/sky-blue", "DELETE");
    expect(blocked.status).toBe(409);
    expect(blocked.json.error).toContain("Tray");
    await call("/products/tray", "DELETE");
    expect((await call("/colours/sky-blue", "DELETE")).status).toBe(200);
  });
});

describe("products", () => {
  it("creates and reads back a product with colours and sizes", async () => {
    await call("/colours", "POST", { colour: colour() });
    const created = await call("/products", "POST", {
      product: product({
        colourIds: ["sky-blue"],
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
