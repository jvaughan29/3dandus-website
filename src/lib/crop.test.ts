import { describe, expect, it } from "vitest";
import { centred, clampOffset, coverScale, cropRect, outputSize, rescale, type Geometry } from "./crop";

const g = (over: Partial<Geometry> = {}): Geometry => ({ iw: 2000, ih: 1000, vw: 400, vh: 400, scale: 0.4, ...over });

describe("coverScale", () => {
  it("fills the window along the shorter side", () => {
    expect(coverScale(2000, 1000, 400, 400)).toBe(0.4);
    expect(coverScale(1000, 2000, 400, 400)).toBe(0.4);
    expect(coverScale(1600, 900, 400, 225)).toBe(0.25);
  });
});

describe("clampOffset", () => {
  it("never lets an edge of the image into the window", () => {
    expect(clampOffset(50, 50, g())).toEqual({ ox: 0, oy: 0 });
    expect(clampOffset(-9999, -9999, g())).toEqual({ ox: -400, oy: 0 });
  });
});

describe("centred and cropRect", () => {
  it("starts with the middle of the image in the window", () => {
    const geo = g();
    const { ox, oy } = centred(geo);
    expect(ox).toBe(-200);
    expect(cropRect(ox, oy, geo)).toEqual({ sx: 500, sy: 0, sw: 1000, sh: 1000 });
  });
});

describe("rescale", () => {
  it("zooms about the centre of the window", () => {
    const geo = g();
    const { ox, oy } = centred(geo);
    const centreBefore = cropRect(ox, oy, geo);
    const zoomed = rescale(ox, oy, geo, 0.8);
    const after = cropRect(zoomed.ox, zoomed.oy, { ...geo, scale: 0.8 });
    expect(after.sx + after.sw / 2).toBeCloseTo(centreBefore.sx + centreBefore.sw / 2);
    expect(after.sw).toBe(500);
  });
});

describe("outputSize", () => {
  it("caps at the maximum width and keeps the shape", () => {
    expect(outputSize(3000, 1600, 1)).toEqual({ width: 1600, height: 1600 });
    expect(outputSize(3200, 2000, 16 / 9)).toEqual({ width: 2000, height: 1125 });
  });
  it("doesn't upscale small crops", () => {
    expect(outputSize(700.6, 1600, 1)).toEqual({ width: 700, height: 700 });
  });
});
