import { CONTENT_QUERIES, assembleContent } from "../../shared/rows";

export async function loadContent(db: D1Database) {
  const results = await db.batch(CONTENT_QUERIES.map((q) => db.prepare(q)));
  return assembleContent(results.map((r) => r.results as Record<string, any>[]));
}

export const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
