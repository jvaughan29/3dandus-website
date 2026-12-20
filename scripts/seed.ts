// Loads seed/data.json into D1 and seed/media/** into R2. Local by default, `--remote` for production.
// Refuses to run if products already exist unless --force, which wipes the content tables first.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentExportSchema } from "../shared/schema";
import { d1Exec, d1Query, isRemote, putObject } from "./lib/wrangler";

const BUCKET = "3dandus-media";
const remote = isRemote();
const force = process.argv.includes("--force");

const data = contentExportSchema.parse(JSON.parse(fs.readFileSync("seed/data.json", "utf8")));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "seed-"));

const q = (v: string | number | boolean | null | undefined): string => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "1" : "0";
  return `'${v.replace(/'/g, "''")}'`;
};
const sql = (name: string, text: string) => {
  const file = path.join(tmp, name);
  fs.writeFileSync(file, text);
  return file;
};

const count = d1Query("SELECT COUNT(*) AS n FROM products;", remote)[0][0].n as number;
if (count > 0 && !force) {
  console.error(`Refusing to seed: ${count} products already exist in the ${remote ? "REMOTE" : "local"} database. Pass --force to wipe content tables first.`);
  process.exit(1);
}

const lines: string[] = [];
if (force) {
  lines.push("DELETE FROM product_images;", "DELETE FROM product_colours;", "DELETE FROM product_sizes;", "DELETE FROM products;", "DELETE FROM colours;", "DELETE FROM site_settings;");
}
lines.push(`INSERT INTO site_settings (id, data, updated_by) VALUES (1, ${q(JSON.stringify(data.site))}, 'seed');`);
data.colours.forEach((c, i) => {
  lines.push(`INSERT INTO colours (id, name, hex, hex2, sort_order, updated_by) VALUES (${q(c.id)}, ${q(c.name)}, ${q(c.hex)}, ${q(c.hex2)}, ${(i + 1) * 10}, 'seed');`);
});
for (const p of data.products) {
  lines.push(
    `INSERT INTO products (slug, name, type, summary, description, price_cents, shipping_cents, sort_order, hidden, length_cm, width_cm, height_cm, diameter_cm, dimensions_note, print_time_hours, includes, care_note, updated_by) VALUES (${[
      p.slug, p.name, p.type, p.summary, p.description, p.priceCents, p.shippingCents, p.sortOrder, p.hidden,
      p.lengthCm, p.widthCm, p.heightCm, p.diameterCm, p.dimensionsNote, p.printTimeHours, p.includes, p.careNote,
    ].map(q).join(", ")}, 'seed');`,
  );
  p.images.forEach((img, i) => lines.push(`INSERT INTO product_images (product_slug, key, thumb_key, position) VALUES (${q(p.slug)}, ${q(img.key)}, ${q(img.thumbKey)}, ${i});`));
  p.colourIds.forEach((id, i) => lines.push(`INSERT INTO product_colours (product_slug, colour_id, position) VALUES (${q(p.slug)}, ${q(id)}, ${i});`));
  p.sizes.forEach((s, i) =>
    lines.push(`INSERT INTO product_sizes (product_slug, id, name, price_cents, height_cm, print_time_hours, position) VALUES (${[p.slug, s.id, s.name, s.priceCents, s.heightCm, s.printTimeHours, i].map(q).join(", ")});`),
  );
}
d1Exec(sql("seed.sql", lines.join("\n")), remote);
console.log(`database: ${data.products.length} products, ${data.colours.length} colours, site settings`);

const types: Record<string, string> = { ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const keys: string[] = [];
const walk = (dir: string) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full);
    else keys.push(path.relative("seed/media", full));
  }
};
walk("seed/media");

let next = 0;
await Promise.all(
  // Parallel local puts fail on the shared miniflare state.
  Array.from({ length: remote ? 6 : 1 }, async () => {
    while (next < keys.length) {
      const key = keys[next++];
      await putObject(BUCKET, key, path.join("seed/media", key), types[path.extname(key)] ?? "application/octet-stream", remote);
    }
  }),
);
console.log(`media: ${keys.length} files uploaded to ${remote ? "remote" : "local"} R2`);
fs.rmSync(tmp, { recursive: true, force: true });
