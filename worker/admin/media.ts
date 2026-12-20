import { ASPECT_TOLERANCE, IMAGE_SLOTS, isImageSlot } from "../../shared/media";
import { jpegSize } from "../../shared/jpeg";
import { webpSize } from "../../shared/webp";
import { newAdminApp } from "./types";

export const mediaRoutes = newAdminApp();

const FORMATS = {
  "image/webp": { ext: "webp", size: webpSize },
  "image/jpeg": { ext: "jpg", size: jpegSize },
} as const;

// Browsers crop, resize and encode before uploading; these checks stop anything else getting into the bucket.
mediaRoutes.post("/", async (c) => {
  const slot = c.req.query("slot");
  if (!isImageSlot(slot)) return c.json({ error: "Unknown image type." }, 400);
  const spec = IMAGE_SLOTS[slot];

  const type = c.req.header("content-type") ?? "";
  if (!(type in FORMATS)) return c.json({ error: "Images must be WebP or JPEG." }, 415);
  const format = FORMATS[type as keyof typeof FORMATS];
  if (Number(c.req.header("content-length") ?? 0) > spec.maxBytes) return c.json({ error: "That image file is too large." }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: "No image received." }, 400);
  if (bytes.length > spec.maxBytes) return c.json({ error: "That image file is too large." }, 413);

  const size = format.size(bytes);
  if (!size) return c.json({ error: "That isn't a valid image." }, 400);
  if (size.width < spec.minWidth || size.width > spec.maxWidth) {
    return c.json({ error: `Images here must be between ${spec.minWidth} and ${spec.maxWidth} pixels wide.` }, 400);
  }
  if (Math.abs(size.width / size.height / spec.aspect - 1) > ASPECT_TOLERANCE) {
    return c.json({ error: "That image has the wrong shape for this spot." }, 400);
  }

  const key = `${spec.folder}/${crypto.randomUUID()}${slot === "product-thumb" ? ".thumb" : ""}.${format.ext}`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type } });
  return c.json({ key, ...size }, 201);
});
