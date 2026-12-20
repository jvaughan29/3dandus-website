import { describe, expect, it } from "vitest";
import { buildSpecs, formatDimensions, formatHours } from "./specs";

const none = { lengthCm: null, widthCm: null, heightCm: null, diameterCm: null, dimensionsNote: null };

describe("formatDimensions", () => {
  it("joins the measurements that are set", () => {
    expect(formatDimensions({ ...none, lengthCm: 22, widthCm: 11, heightCm: 19 })).toBe("22 cm long × 11 cm wide × 19 cm high");
    expect(formatDimensions({ ...none, diameterCm: 6.5 })).toBe("6.5 cm diameter");
  });
  it("appends or stands in with the note", () => {
    expect(formatDimensions({ ...none, lengthCm: 15, widthCm: 14, dimensionsNote: "height varies" })).toBe("15 cm long × 14 cm wide, height varies");
    expect(formatDimensions({ ...none, dimensionsNote: "11 cm" })).toBe("11 cm");
  });
  it("is null when nothing is set", () => {
    expect(formatDimensions(none)).toBeNull();
  });
});

describe("buildSpecs", () => {
  it("leaves out anything that isn't set", () => {
    expect(buildSpecs({ ...none, includes: null, printTimeHours: null, sizes: [] })).toEqual([]);
  });
  it("lists per-size facts after the product facts", () => {
    const specs = buildSpecs({
      ...none,
      includes: null,
      printTimeHours: 1,
      sizes: [{ id: "large", name: "Large", priceCents: 3000, heightCm: 21, printTimeHours: 5 }],
    });
    expect(specs).toEqual([
      { label: "Print time", value: "1 hour" },
      { label: "Large", value: "21 cm high, 5 hours print time" },
    ]);
  });
});

describe("formatHours", () => {
  it("pluralises", () => {
    expect(formatHours(1)).toBe("1 hour");
    expect(formatHours(2.5)).toBe("2.5 hours");
  });
});
