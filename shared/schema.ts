import { z } from "zod";

/* ---------- Content (authored in /content) ---------- */

export const colourSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  hex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "hex colour like #1a1a1a"),
});
export type Colour = z.infer<typeof colourSchema>;

export const sizeFrontmatterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** Price in AUD dollars for this size */
  price: z.number().positive(),
});

export interface Size {
  id: string;
  name: string;
  priceCents: number;
}

export const productFrontmatterSchema = z.object({
  name: z.string().min(1),
  /** Price in AUD dollars, e.g. 24 or 24.5. With `sizes`, set it to the lowest size price (shown as "from"). */
  price: z.number().positive(),
  /** Optional size options. Each size has its own price; the first is the default. */
  sizes: z.array(sizeFrontmatterSchema).default([]),
  summary: z.string().default(""),
  /** Filenames inside public/images/products */
  images: z.array(z.string()).min(1),
  /** Colour ids from content/colours.json */
  colours: z.array(z.string()).min(1),
  /** Overrides the site's default flat shipping rate (AUD dollars) */
  shipping: z.number().nonnegative().optional(),
  /** "seasonal" products appear on the seasonal page; "normal" products on the main shop page */
  type: z.enum(["seasonal", "normal"]),
  /** Lower numbers appear first */
  order: z.number().default(100),
  /** Set true to hide the product from the site */
  hidden: z.boolean().default(false),
  /** Short bullet points shown under the description */
  details: z.array(z.string()).default([]),
});

export const pageFrontmatterSchema = z.object({
  title: z.string().min(1),
});

const linkSchema = z.object({ label: z.string(), href: z.string() });

export const siteSchema = z.object({
  name: z.string(),
  tagline: z.string(),
  description: z.string(),
  /** Canonical public URL, used for sitemap and metadata */
  url: z.string().url(),
  contactEmail: z.string(),
  announcement: z.string().default(""),
  /** Flip to false to pause the shop (browsing stays on, checkout is disabled) */
  acceptingOrders: z.boolean().default(true),
  pausedMessage: z.string().default(""),
  leadTime: z.string(),
  /** Flat shipping rate in AUD dollars */
  shippingFlat: z.number().nonnegative(),
  nav: z.array(linkSchema),
  footerLinks: z.array(linkSchema),
  social: z.array(linkSchema).default([]),
  /** Instagram feed page. `handle` embeds the public profile; `embedUrl` overrides it (e.g. a Behold or SnapWidget iframe URL). */
  /** Current seasonal range. `keyword` is the nav label and page heading (e.g. "Christmas"). */
  seasonal: z.object({ keyword: z.string().min(1), intro: z.string().default("") }),
  /** Intro line under the heading on the shop page */
  shop: z.object({ intro: z.string().default("") }).default({ intro: "" }),
  instagram: z
    .object({
      /** Intro line under the heading on the Instagram page */
      intro: z.string().default(""),
      handle: z.string().default(""),
      embedUrl: z.string().default(""),
    })
    .default({ intro: "", handle: "", embedUrl: "" }),
  hero: z.object({
    title: z.string(),
    subtitle: z.string(),
    image: z.string(),
  }),
  home: z.object({
    /** Which range the home page shows: the "seasonal" range or the "normal" (everyday) range */
    range: z.enum(["seasonal", "normal"]).default("seasonal"),
    everydayHeading: z.string().default("Everyday"),
    seasonalHeading: z.string().default("Moments"),
    /** Heading on the seasonal page; {keyword} is replaced by seasonal.keyword */
    seasonalPageHeading: z.string().default("Moment is {keyword}"),
    storyHeading: z.string(),
    storyBody: z.string(),
    storyCtaLabel: z.string(),
    storyCtaHref: z.string(),
    storyImage: z.string(),
  }),
  about: z.object({
    storyLabel: z.string(),
    storyHeading: z.string(),
    /** Paragraphs separated by blank lines */
    storyBody: z.string(),
    /** Kept separate from home.storyImage so the two can use different photos */
    storyImage: z.string(),
    /** Lines of the pull-quote band */
    quote: z.array(z.string()),
    aboutLabel: z.string(),
    aboutHeading: z.string(),
    aboutBody: z.string(),
    whatWeDoLabel: z.string(),
    whatWeDo: z.array(z.object({ title: z.string(), body: z.string() })),
  }),
});
export type SiteConfig = z.infer<typeof siteSchema>;

/* ---------- Catalog (derived; shared by storefront cart + Worker) ---------- */

export interface CatalogProduct {
  slug: string;
  name: string;
  priceCents: number;
  /** Size options (each with its own price). Empty when the product has one size. The first is the default. */
  sizes: Size[];
  /** Resolved shipping for this product, in cents */
  shippingCents: number;
  image: string;
  colours: Colour[];
}

export interface Catalog {
  acceptingOrders: boolean;
  products: CatalogProduct[];
}

/* ---------- Cart / checkout payloads ---------- */

export const MAX_QTY_PER_LINE = 10;
export const MAX_LINES = 20;

export const cartItemSchema = z.object({
  slug: z.string().min(1).max(100),
  colour: z.string().min(1).max(50),
  /** Required only for products that have sizes; defaults to the first size. */
  size: z.string().min(1).max(50).optional(),
  quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
});
export type CartItem = z.infer<typeof cartItemSchema>;

export const checkoutRequestSchema = z.object({
  items: z.array(cartItemSchema).min(1).max(MAX_LINES),
});
