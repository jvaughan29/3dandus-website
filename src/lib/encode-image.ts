export const decodeImage = (file: File) => createImageBitmap(file, { imageOrientation: "from-image" });

export function renderCrop(bitmap: ImageBitmap, rect: { sx: number; sy: number; sw: number; sh: number }, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't process images.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, width, height);
  return canvas;
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

const QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45, 0.35];

/** JPEG has no transparency, so the picture is laid on white first. */
function flatten(canvas: HTMLCanvasElement) {
  const flat = document.createElement("canvas");
  flat.width = canvas.width;
  flat.height = canvas.height;
  const ctx = flat.getContext("2d");
  if (!ctx) throw new Error("This browser can't process images.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, flat.width, flat.height);
  ctx.drawImage(canvas, 0, 0);
  return flat;
}

/** Encodes as WebP where the browser can (or JPEG when forced), lowering the quality until the file fits in `maxBytes`. */
export async function encodeImage(canvas: HTMLCanvasElement, maxBytes: number, format: "auto" | "jpeg" = "auto"): Promise<Blob> {
  let source = format === "jpeg" ? flatten(canvas) : canvas;
  let type = format === "jpeg" ? "image/jpeg" : "image/webp";
  for (const quality of QUALITIES) {
    let blob = await toBlob(source, type, quality);
    if (blob && blob.type !== type && type === "image/webp") {
      type = "image/jpeg";
      source = flatten(canvas);
      blob = await toBlob(source, type, quality);
    }
    if (!blob || blob.type !== type) throw new Error("This browser can't save photos.");
    if (blob.size <= maxBytes) return blob;
  }
  throw new Error("This photo is too detailed to compress enough. Try a smaller crop.");
}
