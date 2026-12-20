export interface Geometry {
  /** Source image size in pixels */
  iw: number;
  ih: number;
  /** Crop window size on screen */
  vw: number;
  vh: number;
  /** Screen pixels per source pixel */
  scale: number;
}

/** The smallest scale at which the image still covers the whole crop window. */
export const coverScale = (iw: number, ih: number, vw: number, vh: number) => Math.max(vw / iw, vh / ih);

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Keeps the image covering the window. `ox`/`oy` are the image's top-left corner relative to the window. */
export function clampOffset(ox: number, oy: number, g: Geometry) {
  return { ox: clamp(ox, g.vw - g.iw * g.scale, 0), oy: clamp(oy, g.vh - g.ih * g.scale, 0) };
}

export function centred(g: Geometry) {
  return { ox: (g.vw - g.iw * g.scale) / 2, oy: (g.vh - g.ih * g.scale) / 2 };
}

/** Changes scale while keeping whatever is at the window's centre in place. */
export function rescale(ox: number, oy: number, from: Geometry, scale: number) {
  const ratio = scale / from.scale;
  const next = { ...from, scale };
  return { scale, ...clampOffset(from.vw / 2 - (from.vw / 2 - ox) * ratio, from.vh / 2 - (from.vh / 2 - oy) * ratio, next) };
}

/** The region of the source image inside the crop window, in source pixels. */
export function cropRect(ox: number, oy: number, g: Geometry) {
  return { sx: 0 - ox / g.scale, sy: 0 - oy / g.scale, sw: g.vw / g.scale, sh: g.vh / g.scale };
}

/** Output size for a crop: never upscaled past the source, never wider than `maxWidth`. */
export function outputSize(sourceWidth: number, maxWidth: number, aspect: number) {
  const width = Math.max(1, Math.min(maxWidth, Math.floor(sourceWidth)));
  return { width, height: Math.max(1, Math.round(width / aspect)) };
}
