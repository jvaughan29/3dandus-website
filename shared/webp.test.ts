import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { webpSize } from "./webp";

const read = (file: string) => new Uint8Array(fs.readFileSync(file));

describe("webpSize", () => {
  it("reads the size of real lossy WebP files", () => {
    expect(webpSize(read("seed/media/site/hero.webp"))).toEqual({ width: 1600, height: 900 });
    expect(webpSize(read("seed/media/products/trove/trove-1.webp"))).toEqual({ width: 1024, height: 1022 });
    expect(webpSize(read("seed/media/products/trove/trove-1.thumb.webp"))).toEqual({ width: 600, height: 599 });
  });
  it("reads the size from an extended header", () => {
    const b = new Uint8Array(30);
    b.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
    b.set([..."WEBP"].map((c) => c.charCodeAt(0)), 8);
    b.set([..."VP8X"].map((c) => c.charCodeAt(0)), 12);
    b.set([799 & 255, 799 >> 8, 0, 449 & 255, 449 >> 8, 0], 24);
    expect(webpSize(b)).toEqual({ width: 800, height: 450 });
  });
  it("rejects other formats and truncated data", () => {
    expect(webpSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(40).fill(0)]))).toBeNull();
    expect(webpSize(new Uint8Array(10))).toBeNull();
  });
});
