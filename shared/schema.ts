import { z } from "zod";
import { isOldProductsListingHref, rangeForHref } from "./ranges";

const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "hex colour like #1a1a1a");

export const slugSchema = z
  .string()
  .min(1, "Required")
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "lowercase letters, numbers and single hyphens");

export const colourSchema = z.object({
  /** Slug of the name at creation. Never changes: carts reference it. */
  id: slugSchema,
  name: z.string().trim().min(1, "Required").max(60),
  hex: hexColour,
  hex2: hexColour.nullish(),
});
export type Colour = z.infer<typeof colourSchema>;

export const colourInputSchema = colourSchema
  .omit({ id: true })
  .refine((c) => !c.hex2 || c.hex2.toLowerCase() !== c.hex.toLowerCase(), {
    path: ["hex2"],
    message: "Pick a different colour from the first one",
  });
export type ColourInput = z.infer<typeof colourInputSchema>;

export interface Size {
  id: string;
  name: string;
  priceCents: number;
}

const measure = z.number().positive("Must be more than 0").max(10000, "Too large").nullable();
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null));

export const productSizeSchema = z.object({
  id: slugSchema,
  name: z.string().trim().min(1, "Required").max(40),
  priceCents: z.number().int().positive("Enter a price above $0"),
  heightCm: measure,
  printTimeHours: measure,
});
export type ProductSize = z.infer<typeof productSizeSchema>;

export const productImageSchema = z.object({
  key: z.string().min(1),
  /** Small version for cards and search. Null: use the full image. */
  thumbKey: z.string().min(1).nullable(),
});

export const productRecordSchema = z
  .object({
    slug: slugSchema,
    name: z.string().trim().min(1, "Required").max(100),
    type: z.enum(["seasonal", "normal"]),
    summary: z.string().trim().max(300).default(""),
    /** Blank lines separate paragraphs */
    description: z.string().trim().max(5000).default(""),
    /** With sizes, the lowest size price */
    priceCents: z.number().int().positive("Enter a price above $0"),
    /** Null: use the site's flat rate */
    shippingCents: z.number().int().nonnegative().nullable(),
    sortOrder: z.number().int().default(100),
    /** No page, sitemap or search entry */
    hidden: z.boolean().default(false),
    lengthCm: measure,
    widthCm: measure,
    heightCm: measure,
    diameterCm: measure,
    dimensionsNote: optionalText(100),
    printTimeHours: measure,
    includes: optionalText(200),
    careNote: optionalText(300),
    images: z.array(productImageSchema),
    /** In display order; the first is the default */
    colourIds: z.array(slugSchema).min(1, "Add at least one colour"),
    /** In display order; the first is the default */
    sizes: z.array(productSizeSchema),
  })
  .superRefine((p, ctx) => {
    if (!p.hidden && p.images.length === 0) {
      ctx.addIssue({ code: "custom", path: ["images"], message: "A visible product needs at least one image" });
    }
    if (new Set(p.sizes.map((s) => s.id)).size !== p.sizes.length) {
      ctx.addIssue({ code: "custom", path: ["sizes"], message: "Size ids must be unique" });
    }
    if (new Set(p.colourIds).size !== p.colourIds.length) {
      ctx.addIssue({ code: "custom", path: ["colourIds"], message: "A colour can only be listed once" });
    }
  });
export type ProductRecord = z.infer<typeof productRecordSchema>;

export const pageFrontmatterSchema = z.object({
  title: z.string().min(1),
});

const requiredText = z.string().trim().min(1, "Required");
const href = z
  .string()
  .trim()
  .refine((h) => h.startsWith("/") || /^https?:\/\/\S+$/.test(h), "Use a path like /about or a full https:// link");
const linkSchema = z.object({ label: requiredText, href });

export const siteSchema = z.object({
  name: requiredText,
  tagline: requiredText,
  description: requiredText,
  url: z.string().url(),
  contactEmail: z.email(),
  announcement: z.string().default(""),
  /** Flip to false to pause the shop (browsing stays on, checkout is disabled) */
  acceptingOrders: z.boolean().default(true),
  pausedMessage: z.string().default(""),
  leadTime: requiredText,
  /** Flat shipping rate in AUD dollars */
  shippingFlat: z.number().nonnegative(),
  rangePages: z
    .object({
      coreEnabled: z.boolean().default(true),
      seasonalEnabled: z.boolean().default(true),
    })
    .default({ coreEnabled: true, seasonalEnabled: true }),
  /** Menu links for pages other than the two product ranges. Range links come from rangePages. */
  nav: z.array(linkSchema),
  footerLinks: z.array(linkSchema),
  social: z.array(linkSchema).default([]),
  /** Current seasonal range. `keyword` is the nav label and page heading (e.g. "Christmas"). */
  seasonal: z.object({ keyword: z.string().min(1), intro: z.string().default("") }),
  shop: z.object({ intro: z.string().default("") }).default({ intro: "" }),
  instagram: z
    .object({
      intro: z.string().default(""),
      /** Instagram username; drives the Follow button */
      handle: z.string().trim().regex(/^[A-Za-z0-9._]*$/, "Username only, without the @").default(""),
    })
    .default({ intro: "", handle: "" }),
  newsletter: z
    .object({
      enabled: z.boolean().default(true),
      heading: z.string().trim().max(120).default("First to know about new prints & seasonal drops"),
      intro: z.string().trim().max(300).default("Occasional emails when new designs, colours or seasonal pieces land. Unsubscribe anytime."),
    })
    .default({
      enabled: true,
      heading: "First to know about new prints & seasonal drops",
      intro: "Occasional emails when new designs, colours or seasonal pieces land. Unsubscribe anytime.",
    }),
  /** `image` is an R2 object key */
  hero: z.object({
    title: requiredText,
    subtitle: z.string().trim().default(""),
    image: z.string().min(1),
  }),
  home: z.object({
    /** Which range the home page shows: the "seasonal" range or the "normal" (everyday) range */
    range: z.enum(["seasonal", "normal"]).default("seasonal"),
    showRangeButtons: z.boolean().default(true),
    everydayHeading: z.string().default("Everyday"),
    seasonalHeading: z.string().default("Moments"),
    /** Heading on the seasonal page; {keyword} is replaced by seasonal.keyword */
    seasonalPageHeading: z.string().default("Moment is {keyword}"),
    storyHeading: requiredText,
    storyBody: requiredText,
    storyCtaLabel: requiredText,
    storyCtaHref: href,
    storyImage: z.string().min(1),
  }),
  about: z.object({
    storyLabel: requiredText,
    storyHeading: requiredText,
    /** Paragraphs separated by blank lines */
    storyBody: requiredText,
    /** Kept separate from home.storyImage so the two can use different photos */
    storyImage: z.string().min(1),
    quote: z.array(requiredText),
    aboutLabel: requiredText,
    aboutHeading: requiredText,
    aboutBody: requiredText,
    whatWeDoLabel: requiredText,
    whatWeDo: z.array(z.object({ title: requiredText, body: requiredText })),
  }),
}).superRefine((site, ctx) => {
  if (!site.rangePages.coreEnabled && !site.rangePages.seasonalEnabled) {
    ctx.addIssue({
      code: "custom",
      path: ["rangePages", "coreEnabled"],
      message: "Keep at least one product range enabled.",
    });
  }

  if (site.home.range === "normal" && !site.rangePages.coreEnabled) {
    ctx.addIssue({
      code: "custom",
      path: ["home", "range"],
      message: "Choose an enabled range for the homepage, or turn Core back on.",
    });
  }
  if (site.home.range === "seasonal" && !site.rangePages.seasonalEnabled) {
    ctx.addIssue({
      code: "custom",
      path: ["home", "range"],
      message: "Choose an enabled range for the homepage, or turn Seasonal back on.",
    });
  }

  site.nav.forEach((link, i) => {
    if (isOldProductsListingHref(link.href, site.url)) {
      ctx.addIssue({
        code: "custom",
        path: ["nav", i, "href"],
        message: "The Core collection page is now at /core.",
      });
      return;
    }
    if (rangeForHref(link.href, site.url)) {
      ctx.addIssue({
        code: "custom",
        path: ["nav", i, "href"],
        message: "Core and Seasonal links are controlled by their range settings.",
      });
    }
  });

  site.footerLinks.forEach((link, i) => {
    if (isOldProductsListingHref(link.href, site.url)) {
      ctx.addIssue({ code: "custom", path: ["footerLinks", i, "href"], message: "The Core collection page is now at /core." });
      return;
    }
    const range = rangeForHref(link.href, site.url);
    if (range && !(range === "normal" ? site.rangePages.coreEnabled : site.rangePages.seasonalEnabled)) {
      ctx.addIssue({ code: "custom", path: ["footerLinks", i, "href"], message: "Remove this link or enable its range page first." });
    }
  });

  if (isOldProductsListingHref(site.home.storyCtaHref, site.url)) {
    ctx.addIssue({ code: "custom", path: ["home", "storyCtaHref"], message: "The Core collection page is now at /core." });
  } else {
    const range = rangeForHref(site.home.storyCtaHref, site.url);
    if (range && !(range === "normal" ? site.rangePages.coreEnabled : site.rangePages.seasonalEnabled)) {
      ctx.addIssue({ code: "custom", path: ["home", "storyCtaHref"], message: "Choose an enabled page for this link." });
    }
  }
});
export type SiteConfig = z.infer<typeof siteSchema>;

export const contentExportSchema = z.object({
  site: siteSchema,
  colours: z.array(colourSchema),
  products: z.array(productRecordSchema),
});
export type ContentExport = z.infer<typeof contentExportSchema>;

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

export const MAX_QTY_PER_LINE = 10;
export const MAX_LINES = 20;

export const cartItemSchema = z.object({
  slug: z.string().min(1).max(100),
  colour: z.string().min(1).max(50).optional(),
  /** Required only for products that have sizes; defaults to the first size. */
  size: z.string().min(1).max(50).optional(),
  quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
});
export type CartItem = z.infer<typeof cartItemSchema>;

export const checkoutRequestSchema = z.object({
  items: z.array(cartItemSchema).min(1).max(MAX_LINES),
  pickupToken: z.string().min(1).max(100).optional(),
  marketingOptIn: z.boolean().optional(),
});
