// Single place that decides where images are served from.
// To move images to external storage later, change the bases below.
const PRODUCT_IMAGE_BASE = "/images/products";

export const productImageUrl = (file: string) => `${PRODUCT_IMAGE_BASE}/${file}`;

// Images with "-studio" in the filename were shot on a white/light grey backdrop, so CSS blends them
// into the page colour. Everything else (lifestyle, coloured backdrops) is shown as photographed.
export const isStudioShot = (file: string) => file.includes("-studio");
