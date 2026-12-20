import { describe, expect, it } from "vitest";
import { slugify } from "./slug";

describe("slugify", () => {
  it("lower-cases and hyphenates", () => {
    expect(slugify("Forest Moss Green")).toBe("forest-moss-green");
  });
  it("spells out ampersands and drops apostrophes", () => {
    expect(slugify("Mess & Method")).toBe("mess-and-method");
    expect(slugify("Joscar's Pick")).toBe("joscars-pick");
  });
  it("strips accents and stray punctuation", () => {
    expect(slugify("  Café  Crème!! ")).toBe("cafe-creme");
  });
  it("returns an empty string when nothing usable is left", () => {
    expect(slugify("***")).toBe("");
  });
  it("never ends in a hyphen after truncation", () => {
    const slug = slugify(`${"a".repeat(79)} b`);
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug.endsWith("-")).toBe(false);
  });
});
