// Exports content from D1 to .generated/content.json (the storefront build) and worker/generated/*.json
// (bundled into the Worker). Local database by default; `--remote` or CONTENT_SOURCE=remote reads production.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { CONTENT_QUERIES, assembleContent } from "../shared/rows";
import { contentExportSchema } from "../shared/schema";
import { d1Query, isRemote } from "./lib/wrangler";

const remote = isRemote();
const { site: storedSite, colours, products } = assembleContent(d1Query(CONTENT_QUERIES.join(" "), remote));

if (!storedSite) {
  console.error(`No site settings in the ${remote ? "remote" : "local"} database. Locally, run: npm run db:reset`);
  process.exit(1);
}

const parsed = contentExportSchema.safeParse({
  site: storedSite.data,
  colours,
  products,
});
if (!parsed.success) {
  console.error(`Invalid content in the ${remote ? "remote" : "local"} database:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}
const content = parsed.data;

const colourIds = new Set(content.colours.map((c) => c.id));
for (const p of content.products) {
  for (const id of p.colourIds) {
    if (!colourIds.has(id)) throw new Error(`Product "${p.slug}" uses unknown colour "${id}"`);
  }
}

fs.mkdirSync(".generated", { recursive: true });
fs.writeFileSync(".generated/content.json", JSON.stringify(content));

// Imported here because content.ts reads the file written above.
const { getCatalog, getSite } = await import("../src/lib/content");
const dir = path.join(process.cwd(), "worker", "generated");
fs.mkdirSync(dir, { recursive: true });
const catalog = getCatalog();
fs.writeFileSync(path.join(dir, "catalog.json"), JSON.stringify(catalog, null, 2));
const site = getSite();
fs.writeFileSync(path.join(dir, "site.json"), JSON.stringify({ name: site.name, leadTime: site.leadTime }, null, 2));

console.log(`content (${remote ? "REMOTE" : "local"} database): ${catalog.products.length} visible products, ${content.colours.length} colours -> .generated/, worker/generated/`);
