// Single place that decides where images are served from.
// To move images to external storage later, change the bases below.
const PRODUCT_IMAGE_BASE = "/images/products";

export const productImageUrl = (file: string) => `${PRODUCT_IMAGE_BASE}/${file}`;

// Studio shots (white/light grey backdrop) are blended into the page colour with CSS.
// Lifestyle photos must have "-setting" in the filename so they are left untouched.
export const isStudioShot = (file: string) => !file.includes("-setting");
