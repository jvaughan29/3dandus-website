import { productRecordSchema, type ProductRecord } from "../../shared/schema";
import { loadContent, NOW_SQL } from "./db";
import { missingMedia, notFound, readBody, rejected, stale, type Ctx } from "./http";
import { newAdminApp } from "./types";

export const productRoutes = newAdminApp();

const COLUMNS = [
  "name", "type", "summary", "description", "price_cents", "shipping_cents", "sort_order", "hidden",
  "length_cm", "width_cm", "height_cm", "diameter_cm", "dimensions_note", "print_time_hours", "includes", "care_note",
] as const;

const values = (p: ProductRecord) => [
  p.name, p.type, p.summary, p.description, p.priceCents, p.shippingCents, p.sortOrder, p.hidden ? 1 : 0,
  p.lengthCm, p.widthCm, p.heightCm, p.diameterCm, p.dimensionsNote, p.printTimeHours, p.includes, p.careNote,
];

/** Rules that need the database or storage. Returns field errors, or null when the product is fine. */
async function problems(c: Ctx, product: ProductRecord): Promise<Record<string, string> | null> {
  const fields: Record<string, string> = {};
  const { colours } = await loadContent(c.env.DB);
  const known = new Set(colours.map((x) => x.id));
  product.colourIds.forEach((id, i) => {
    if (!known.has(id)) fields[`colourIds.${i}`] = "This colour no longer exists";
  });
  const missing = await missingMedia(c.env, product.images.flatMap((i) => [i.key, i.thumbKey]));
  if (missing.length) fields.images = "An image could not be found. Remove it and add it again.";
  return Object.keys(fields).length ? fields : null;
}

function normalise(product: ProductRecord): ProductRecord {
  return product.sizes.length ? { ...product, priceCents: Math.min(...product.sizes.map((s) => s.priceCents)) } : product;
}

function writeStatements(c: Ctx, p: ProductRecord, mode: "insert" | "update") {
  const db = c.env.DB;
  const by = c.get("adminEmail");
  const main =
    mode === "insert"
      ? db
          .prepare(`INSERT INTO products (slug, ${COLUMNS.join(", ")}, updated_by) VALUES (?, ${COLUMNS.map(() => "?").join(", ")}, ?)`)
          .bind(p.slug, ...values(p), by)
      : db
          .prepare(`UPDATE products SET ${COLUMNS.map((col) => `${col} = ?`).join(", ")}, updated_at = ${NOW_SQL}, updated_by = ? WHERE slug = ?`)
          .bind(...values(p), by, p.slug);

  return [
    main,
    db.prepare("DELETE FROM product_images WHERE product_slug = ?").bind(p.slug),
    db.prepare("DELETE FROM product_colours WHERE product_slug = ?").bind(p.slug),
    db.prepare("DELETE FROM product_sizes WHERE product_slug = ?").bind(p.slug),
    ...p.images.map((img, i) =>
      db.prepare("INSERT INTO product_images (product_slug, key, thumb_key, position) VALUES (?, ?, ?, ?)").bind(p.slug, img.key, img.thumbKey, i),
    ),
    ...p.colourIds.map((id, i) =>
      db.prepare("INSERT INTO product_colours (product_slug, colour_id, position) VALUES (?, ?, ?)").bind(p.slug, id, i),
    ),
    ...p.sizes.map((s, i) =>
      db
        .prepare("INSERT INTO product_sizes (product_slug, id, name, price_cents, height_cm, print_time_hours, position) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(p.slug, s.id, s.name, s.priceCents, s.heightCm, s.printTimeHours, i),
    ),
  ];
}

productRoutes.get("/", async (c) => c.json({ products: (await loadContent(c.env.DB)).products }));

productRoutes.get("/:slug", async (c) => {
  const product = (await loadContent(c.env.DB)).products.find((p) => p.slug === c.req.param("slug"));
  return product ? c.json({ product }) : notFound(c, "Product");
});

productRoutes.post("/", async (c) => {
  const body = await readBody(c, "product", productRecordSchema);
  if ("response" in body) return body.response;
  const product = normalise(body.value);

  const { products } = await loadContent(c.env.DB);
  if (products.some((p) => p.slug === product.slug)) return rejected(c, { slug: "A product with this URL already exists" }, 409);
  const fields = await problems(c, product);
  if (fields) return rejected(c, fields);

  await c.env.DB.batch(writeStatements(c, product, "insert"));
  const saved = (await loadContent(c.env.DB)).products.find((p) => p.slug === product.slug);
  return c.json({ product: saved }, 201);
});

productRoutes.put("/:slug", async (c) => {
  const slug = c.req.param("slug");
  const body = await readBody(c, "product", productRecordSchema);
  if ("response" in body) return body.response;
  const product = normalise({ ...body.value, slug });

  const existing = (await loadContent(c.env.DB)).products.find((p) => p.slug === slug);
  if (!existing) return notFound(c, "Product");
  if (body.updatedAt !== existing.updatedAt) return stale(c);
  const fields = await problems(c, product);
  if (fields) return rejected(c, fields);

  await c.env.DB.batch(writeStatements(c, product, "update"));
  const saved = (await loadContent(c.env.DB)).products.find((p) => p.slug === slug);
  return c.json({ product: saved });
});

productRoutes.delete("/:slug", async (c) => {
  const slug = c.req.param("slug");
  const existing = (await loadContent(c.env.DB)).products.find((p) => p.slug === slug);
  if (!existing) return notFound(c, "Product");
  await c.env.DB.prepare("DELETE FROM products WHERE slug = ?").bind(slug).run();
  return c.json({ ok: true });
});
