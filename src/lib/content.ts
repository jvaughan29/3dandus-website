import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import { z } from "zod";
import {
  contentExportSchema,
  pageFrontmatterSchema,
  type Catalog,
  type Colour,
  type ContentExport,
  type Size,
  type SiteConfig,
} from "../../shared/schema";
import { toCents } from "../../shared/pricing";
import { mediaUrl, type ProductImage } from "./images";
import type { SearchItem } from "./search";
import { buildSpecs, type Spec } from "./specs";

const PAGES_DIR = path.join(process.cwd(), "content", "pages");
const CONTENT_FILE = path.join(process.cwd(), ".generated", "content.json");

// Re-read when the file changes so `next dev` picks up a re-export.
let cache: { mtimeMs: number; data: ContentExport } | undefined;
function readContent(): ContentExport {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(CONTENT_FILE);
  } catch {
    throw new Error("Missing .generated/content.json. Run `npm run content` (it reads the D1 database).");
  }
  if (cache?.mtimeMs !== stat.mtimeMs) {
    const result = contentExportSchema.safeParse(JSON.parse(fs.readFileSync(CONTENT_FILE, "utf8")));
    if (!result.success) throw new Error(`Invalid .generated/content.json:\n${z.prettifyError(result.error)}`);
    cache = { mtimeMs: stat.mtimeMs, data: result.data };
  }
  return cache.data;
}

const renderMarkdown = (body: string) => marked.parse(body, { async: false }) as string;

/* ---------- Site ---------- */

export function getSite(): SiteConfig {
  const site = structuredClone(readContent().site);
  site.hero.image = mediaUrl(site.hero.image);
  site.home.storyImage = mediaUrl(site.home.storyImage);
  site.about.storyImage = mediaUrl(site.about.storyImage);
  return site;
}
export const getColours = (): Colour[] => readContent().colours;

/* ---------- Products ---------- */

export interface Product {
  slug: string;
  name: string;
  priceCents: number;
  sizes: Size[];
  shippingCents: number;
  summary: string;
  images: ProductImage[];
  colours: Colour[];
  type: "seasonal" | "normal";
  order: number;
  description: string[];
  specs: Spec[];
  careNote: string | null;
}

export function getProducts(): Product[] {
  const { colours, products } = readContent();
  const site = getSite();
  const colourById = new Map(colours.map((c) => [c.id, c]));

  return products
    .filter((p) => !p.hidden)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      priceCents: p.priceCents,
      sizes: p.sizes.map((s) => ({ id: s.id, name: s.name, priceCents: s.priceCents })),
      shippingCents: p.shippingCents ?? toCents(site.shippingFlat),
      summary: p.summary,
      images: p.images.map((i) => ({ url: mediaUrl(i.key), thumbUrl: mediaUrl(i.thumbKey ?? i.key) })),
      colours: p.colourIds.map((id) => {
        const colour = colourById.get(id);
        if (!colour) throw new Error(`Product "${p.slug}" uses unknown colour "${id}"`);
        return colour;
      }),
      type: p.type,
      order: p.sortOrder,
      description: p.description.split(/\n\s*\n/).filter(Boolean),
      specs: buildSpecs(p),
      careNote: p.careNote,
    }))
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export const getProduct = (slug: string) => getProducts().find((p) => p.slug === slug);

export function getCatalog(): Catalog {
  return {
    acceptingOrders: getSite().acceptingOrders,
    products: getProducts().map((p) => ({
      slug: p.slug,
      name: p.name,
      priceCents: p.priceCents,
      sizes: p.sizes,
      shippingCents: p.shippingCents,
      image: p.images[0].thumbUrl,
      colours: p.colours,
    })),
  };
}

export function getSearchIndex(): SearchItem[] {
  return getProducts().map((p) => ({
    slug: p.slug,
    name: p.name,
    summary: p.summary,
    image: p.images[0].thumbUrl,
    priceCents: p.priceCents,
    fromPrice: p.sizes.length > 1,
    colours: p.colours.map((c) => c.name),
    text: [...p.specs.map((s) => `${s.label} ${s.value}`), p.sizes.map((s) => s.name).join(" "), ...p.description, p.careNote ?? ""].join(" "),
    order: p.order,
  }));
}

/* ---------- Static pages ---------- */

export interface Page {
  slug: string;
  title: string;
  html: string;
}

export function getPages(): Page[] {
  return fs
    .readdirSync(PAGES_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((file) => {
      const parsed = matter(fs.readFileSync(path.join(PAGES_DIR, file), "utf8"));
      const result = pageFrontmatterSchema.safeParse(parsed.data);
      if (!result.success) throw new Error(`Invalid frontmatter in content/pages/${file}:\n${z.prettifyError(result.error)}`);
      return { slug: file.replace(/\.md$/, ""), title: result.data.title, html: renderMarkdown(parsed.content) };
    });
}

export const getPage = (slug: string) => getPages().find((p) => p.slug === slug);
