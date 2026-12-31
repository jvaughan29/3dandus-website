export interface ImageSlotSpec {
  /** Width divided by height */
  aspect: number;
  minWidth: number;
  maxWidth: number;
  maxBytes: number;
  folder: string;
  /** Slot of the small version uploaded alongside, if any */
  thumb?: ImageSlot;
  /** Force JPEG encoding (best compatibility across email clients) */
  format?: "jpeg";
}

export type ImageSlot = "product" | "product-thumb" | "hero" | "story" | "email";

export const IMAGE_SLOTS: Record<ImageSlot, ImageSlotSpec> = {
  product: { aspect: 1, minWidth: 300, maxWidth: 1600, maxBytes: 1_000_000, folder: "products", thumb: "product-thumb" },
  "product-thumb": { aspect: 1, minWidth: 150, maxWidth: 600, maxBytes: 250_000, folder: "products" },
  hero: { aspect: 16 / 9, minWidth: 800, maxWidth: 2000, maxBytes: 1_000_000, folder: "site" },
  story: { aspect: 1, minWidth: 300, maxWidth: 1600, maxBytes: 1_000_000, folder: "site" },
  email: { aspect: 16 / 9, minWidth: 600, maxWidth: 1200, maxBytes: 500_000, folder: "email", format: "jpeg" },
};

export const isImageSlot = (value: unknown): value is ImageSlot => typeof value === "string" && value in IMAGE_SLOTS;

export const ASPECT_TOLERANCE = 0.02;
