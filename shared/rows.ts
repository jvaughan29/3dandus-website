import type { Colour, ProductRecord } from "./schema";

/** Read queries for all site content. Result sets come back in this order. */
export const CONTENT_QUERIES = [
  "SELECT data, updated_at, updated_by FROM site_settings WHERE id = 1;",
  "SELECT id, name, hex, hex2, updated_at, updated_by FROM colours ORDER BY sort_order, name;",
  "SELECT * FROM products ORDER BY sort_order, name;",
  "SELECT product_slug, key, thumb_key FROM product_images ORDER BY product_slug, position;",
  "SELECT product_slug, colour_id FROM product_colours ORDER BY product_slug, position;",
  "SELECT product_slug, id, name, price_cents, height_cm, print_time_hours FROM product_sizes ORDER BY product_slug, position;",
] as const;

type Row = Record<string, any>;
export type ContentRows = readonly Row[][];

export interface Stamped {
  updatedAt: string;
  updatedBy: string | null;
}
export type StoredColour = Colour & Stamped;
export type StoredProduct = ProductRecord & Stamped;
export interface StoredSite extends Stamped {
  data: unknown;
}

/** Joins the result sets of CONTENT_QUERIES into colours, products and the site document. Not validated. */
export function assembleContent([siteRows, colourRows, productRows, imageRows, productColourRows, sizeRows]: ContentRows) {
  const site: StoredSite | null = siteRows[0]
    ? { data: JSON.parse(siteRows[0].data), updatedAt: siteRows[0].updated_at, updatedBy: siteRows[0].updated_by }
    : null;

  const colours: StoredColour[] = colourRows.map((c) => ({
    id: c.id,
    name: c.name,
    hex: c.hex,
    hex2: c.hex2,
    updatedAt: c.updated_at,
    updatedBy: c.updated_by,
  }));

  const of = (rows: Row[], slug: string) => rows.filter((r) => r.product_slug === slug);
  const products: StoredProduct[] = productRows.map((p) => ({
    slug: p.slug,
    name: p.name,
    type: p.type,
    summary: p.summary,
    description: p.description,
    priceCents: p.price_cents,
    shippingCents: p.shipping_cents,
    sortOrder: p.sort_order,
    hidden: p.hidden === 1,
    lengthCm: p.length_cm,
    widthCm: p.width_cm,
    heightCm: p.height_cm,
    diameterCm: p.diameter_cm,
    dimensionsNote: p.dimensions_note,
    printTimeHours: p.print_time_hours,
    includes: p.includes,
    careNote: p.care_note,
    images: of(imageRows, p.slug).map((i) => ({ key: i.key, thumbKey: i.thumb_key })),
    colourIds: of(productColourRows, p.slug).map((c) => c.colour_id),
    sizes: of(sizeRows, p.slug).map((s) => ({
      id: s.id,
      name: s.name,
      priceCents: s.price_cents,
      heightCm: s.height_cm,
      printTimeHours: s.print_time_hours,
    })),
    updatedAt: p.updated_at,
    updatedBy: p.updated_by,
  }));

  return { site, colours, products };
}
