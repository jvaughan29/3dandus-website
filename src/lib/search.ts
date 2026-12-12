/** One product as the header search sees it. Built at build time, searched in the browser. */
export interface SearchItem {
  slug: string;
  name: string;
  summary: string;
  image: string;
  priceCents: number;
  /** True when the price is a "from" price (several sizes). */
  fromPrice: boolean;
  colours: string[];
  /** Everything else worth matching: details and the description as plain text. */
  text: string;
  order: number;
}

/** Lower-case and strip accents so "Cafe" matches "Café". */
const normalise = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export const tokenise = (query: string) =>
  normalise(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);

/** Field weights: a hit in the name matters most, the long description least. */
const WEIGHT = { name: 10, colour: 5, summary: 3, text: 1 } as const;
const NAME_PREFIX_BONUS = 5;

interface Prepared {
  item: SearchItem;
  name: string;
  nameWords: string[];
  colours: string;
  summary: string;
  text: string;
}

export function prepare(items: SearchItem[]): Prepared[] {
  return items.map((item) => {
    const name = normalise(item.name);
    return {
      item,
      name,
      nameWords: name.split(/[^a-z0-9]+/).filter(Boolean),
      colours: normalise(item.colours.join(" ")),
      summary: normalise(item.summary),
      text: normalise(item.text),
    };
  });
}

/**
 * Every word of the query must appear somewhere in the product (any field).
 * Score is the sum of the best field hit for each word, so "pink tray" can
 * match a colour and a description word. Ties keep the shop's own ordering.
 */
export function search(prepared: Prepared[], query: string): SearchItem[] {
  const terms = tokenise(query);
  if (terms.length === 0) return [];

  const scored: { item: SearchItem; score: number }[] = [];
  for (const p of prepared) {
    let score = 0;
    let matchedAll = true;
    for (const term of terms) {
      let best = 0;
      if (p.name.includes(term)) {
        best = WEIGHT.name + (p.nameWords.some((w) => w.startsWith(term)) ? NAME_PREFIX_BONUS : 0);
      } else if (p.colours.includes(term)) best = WEIGHT.colour;
      else if (p.summary.includes(term)) best = WEIGHT.summary;
      else if (p.text.includes(term)) best = WEIGHT.text;
      if (best === 0) {
        matchedAll = false;
        break;
      }
      score += best;
    }
    if (matchedAll) scored.push({ item: p.item, score });
  }

  return scored.sort((a, b) => b.score - a.score || a.item.order - b.item.order).map((s) => s.item);
}
