import { describe, expect, it } from "vitest";
import { prepare, search, type SearchItem } from "./search";

const item = (over: Partial<SearchItem> & Pick<SearchItem, "slug" | "name">): SearchItem => ({
  summary: "",
  image: "x.webp",
  priceCents: 1000,
  fromPrice: false,
  colours: [],
  text: "",
  order: 1,
  ...over,
});

const items = [
  item({ slug: "trove", name: "Trove Set", summary: "Stackable trays", colours: ["Pink", "Ice blue"], text: "jewellery and keys", order: 2 }),
  item({ slug: "coasters", name: "Frost Coasters", summary: "Textured coasters", colours: ["Ice blue"], text: "protect your table", order: 1 }),
  item({ slug: "tree", name: "Japandi Tree", summary: "A minimalist tree", colours: ["Cream"], text: "pink ribbon", order: 3 }),
];
const index = prepare(items);
const slugs = (q: string) => search(index, q).map((i) => i.slug);

describe("search", () => {
  it("returns nothing for an empty query", () => {
    expect(slugs("")).toEqual([]);
    expect(slugs("   ")).toEqual([]);
  });

  it("matches names case-insensitively and by substring", () => {
    expect(slugs("TROVE")).toEqual(["trove"]);
    expect(slugs("coast")).toEqual(["coasters"]);
  });

  it("matches colours, summaries and descriptions", () => {
    expect(slugs("cream")).toEqual(["tree"]);
    expect(slugs("stackable")).toEqual(["trove"]);
    expect(slugs("keys")).toEqual(["trove"]);
  });

  it("ranks a colour hit above a description hit", () => {
    // "pink" is a colour of Trove but only description text for the tree.
    expect(slugs("pink")).toEqual(["trove", "tree"]);
  });

  it("ranks a name hit above everything else", () => {
    expect(slugs("tree")).toEqual(["tree"]);
  });

  it("requires every word to match, in any field", () => {
    expect(slugs("ice blue")).toEqual(["coasters", "trove"]);
    expect(slugs("pink trays")).toEqual(["trove"]);
    expect(slugs("pink coasters")).toEqual([]);
  });

  it("ignores accents and punctuation", () => {
    expect(search(prepare([item({ slug: "c", name: "Café Mat" })]), "cafe").length).toBe(1);
    expect(slugs("frost-coasters")).toEqual(["coasters"]);
  });
});
