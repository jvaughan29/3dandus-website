import { describe, expect, it } from "vitest";
import { jpegSize } from "./jpeg";

function jpeg(width: number, height: number, frameMarker = 0xc0) {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x06, 0x4a, 0x46, 0x49, 0x46,
    0xff, 0xff,
    0xff, 0xc4, 0x00, 0x04, 0x00, 0x00,
    0xff, frameMarker, 0x00, 0x0b, 0x08, height >> 8, height & 255, width >> 8, width & 255, 0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
}

describe("jpegSize", () => {
  it("reads the size past other segments", () => {
    expect(jpegSize(jpeg(1600, 1200))).toEqual({ width: 1600, height: 1200 });
  });
  it("reads progressive files", () => {
    expect(jpegSize(jpeg(900, 900, 0xc2))).toEqual({ width: 900, height: 900 });
  });
  it("rejects other formats and truncated data", () => {
    expect(jpegSize(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0]))).toBeNull();
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
    expect(jpegSize(new Uint8Array(0))).toBeNull();
  });
});
