import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import { z } from "zod";
import {
  colourSchema,
  pageFrontmatterSchema,
  productFrontmatterSchema,
  siteSchema,
  type Catalog,
  type Colour,
  type Size,
  type SiteConfig,
} from "../../shared/schema";
import { toCents } from "../../shared/pricing";
import type { SearchItem } from "./search";

const CONTENT_DIR = path.join(process.cwd(), "content");

function readJson<T>(file: string, schema: z.ZodType<T>): T {
  const raw = fs.readFileSync(path.join(CONTENT_DIR, file), "utf8");
  const result = schema.safeParse(JSON.parse(raw));
  if (!result.success) {
    throw new Error(`Invalid content/${file}:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

function readMarkdownDir<T>(dir: string, schema: z.ZodType<T>) {
  const full = path.join(CONTENT_DIR, dir);
  return fs
    .readdirSync(full)
    .filter((f) => f.endsWith(".md"))
    .map((file) => {
      const parsed = matter(fs.readFileSync(path.join(full, file), "utf8"));
      const result = schema.safeParse(parsed.data);
      if (!result.success) {
        throw new Error(`Invalid frontmatter in content/${dir}/${file}:\n${z.prettifyError(result.error)}`);
      }
      return { slug: file.replace(/\.md$/, ""), data: result.data, body: parsed.content };
    });
}

const renderMarkdown = (body: string) => marked.parse(body, { async: false }) as string;

/* ---------- Site ---------- */

export const getSite = (): SiteConfig => readJson("site.json", siteSchema);
export const getColours = (): Colour[] => readJson("colours.json", z.array(colourSchema));

/* ---------- Products ---------- */

export interface Product {
  slug: string;
  name: string;
  priceCents: number;
  sizes: Size[];
  shippingCents: number;
  summary: string;
  images: string[];
  colours: Colour[];
  type: "seasonal" | "normal";
  order: number;
  details: string[];
  descriptionHtml: string;
}

export function getProducts(): Product[] {
  const site = getSite();
  const colours = getColours();
  const colourById = new Map(colours.map((c) => [c.id, c]));

  return readMarkdownDir("products", productFrontmatterSchema)
    .filter((p) => !p.data.hidden)
    .map(({ slug, data, body }) => {
      const productColours = data.colours.map((id) => {
        const colour = colourById.get(id);
        if (!colour) throw new Error(`content/products/${slug}.md uses unknown colour "${id}"`);
        return colour;
      });
      for (const image of data.images) {
        if (!fs.existsSync(path.join(process.cwd(), "public", "images", "products", image))) {
          throw new Error(`content/products/${slug}.md references missing image "${image}"`);
        }
      }
      return {
        slug,
        name: data.name,
        priceCents: toCents(data.sizes.length ? Math.min(...data.sizes.map((s) => s.price)) : data.price),
        sizes: data.sizes.map((s) => ({ id: s.id, name: s.name, priceCents: toCents(s.price) })),
        shippingCents: toCents(data.shipping ?? site.shippingFlat),
        summary: data.summary,
        images: data.images,
        colours: productColours,
        type: data.type,
        order: data.order,
        details: data.details,
        descriptionHtml: renderMarkdown(body),
      };
    })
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
      image: p.images[0],
      colours: p.colours,
    })),
  };
}

/** Plain-text search index for the header search, built at build time. */
export function getSearchIndex(): SearchItem[] {
  const stripHtml = (html: string) =>
    html
      .replace(/<[^>]*>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  return getProducts().map((p) => ({
    slug: p.slug,
    name: p.name,
    summary: p.summary,
    image: p.images[0],
    priceCents: p.priceCents,
    fromPrice: p.sizes.length > 1,
    colours: p.colours.map((c) => c.name),
    text: [...p.details, p.sizes.map((s) => s.name).join(" "), stripHtml(p.descriptionHtml)].join(" "),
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
  return readMarkdownDir("pages", pageFrontmatterSchema).map(({ slug, data, body }) => ({
    slug,
    title: data.title,
    html: renderMarkdown(body),
  }));
}

export const getPage = (slug: string) => getPages().find((p) => p.slug === slug);
