import { collectMediaKeys } from "../shared/media-keys";
import { siteSchema } from "../shared/schema";
import { loadContent } from "./admin/db";
import type { Env } from "./env";

const MIN_AGE_MS = 24 * 60 * 60_000;

/**
 * Deletes images nothing points at. An image is kept if the database references it, if the live
 * site was built from it, or if it was uploaded within the last day (an edit may be unsaved).
 */
export async function sweepMedia(env: Pick<Env, "DB" | "MEDIA">, now = Date.now()): Promise<{ deleted: number } | { skipped: string }> {
  const content = await loadContent(env.DB);
  const site = siteSchema.safeParse(content.site?.data);
  if (!site.success) return { skipped: "site settings are missing or invalid" };

  const state = await env.DB.prepare("SELECT published_keys FROM publish_state WHERE id = 1").first<{ published_keys: string }>();
  const keep = collectMediaKeys(site.data, content.products);
  for (const key of JSON.parse(state?.published_keys ?? "[]") as string[]) keep.add(key);
  const emailRows = await env.DB.prepare(
    "SELECT hero_image_key, instagram_card FROM email_drafts WHERE hero_image_key IS NOT NULL OR instagram_card IS NOT NULL",
  ).all<{ hero_image_key: string | null; instagram_card: string | null }>();
  for (const row of emailRows.results) {
    if (row.hero_image_key) keep.add(row.hero_image_key);
    if (row.instagram_card) {
      try {
        const card = JSON.parse(row.instagram_card) as { imageKey?: unknown };
        if (typeof card.imageKey === "string" && card.imageKey) keep.add(card.imageKey);
      } catch {}
    }
  }

  let deleted = 0;
  let cursor: string | undefined;
  do {
    const page = await env.MEDIA.list({ cursor, limit: 1000 });
    const doomed = page.objects.filter((o) => !keep.has(o.key) && now - o.uploaded.getTime() > MIN_AGE_MS).map((o) => o.key);
    if (doomed.length > 0) await env.MEDIA.delete(doomed);
    deleted += doomed.length;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return { deleted };
}
