// Single place that decides where images are served from.
// To move images to external storage later, change the bases below.
const PRODUCT_IMAGE_BASE = "/images/products";
const BLOG_IMAGE_BASE = "/images/blog";

export const productImageUrl = (file: string) => `${PRODUCT_IMAGE_BASE}/${file}`;
export const blogImageUrl = (file: string) => `${BLOG_IMAGE_BASE}/${file}`;
