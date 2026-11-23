// Writes build-time data the Worker needs (product prices, site name) from /content.
import fs from "node:fs";
import path from "node:path";
import { getCatalog, getSite } from "../src/lib/content";

const dir = path.join(process.cwd(), "worker", "generated");
fs.mkdirSync(dir, { recursive: true });

const catalog = getCatalog();
fs.writeFileSync(path.join(dir, "catalog.json"), JSON.stringify(catalog, null, 2));

const site = getSite();
fs.writeFileSync(
  path.join(dir, "site.json"),
  JSON.stringify({ name: site.name, leadTime: site.leadTime }, null, 2),
);

console.log(`catalog: ${catalog.products.length} products -> worker/generated/`);
