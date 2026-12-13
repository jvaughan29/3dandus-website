import type { Env } from "./env";

export interface InstagramPost {
  id: string;
  type: "image" | "video" | "carousel";
  imageUrl: string;
  /** Videos only: playable mp4 (signed, expires like the images) */
  videoUrl?: string;
  permalink: string;
  caption: string;
  timestamp: string;
}

export const MAX_POSTS = 48;
/** Cached copy is served as-is for this long. */
export const FRESH_MS = 60 * 60 * 1000;
/** A claimed refresh blocks other refreshes for this long (also throttles retries after failures). */
export const REFRESH_LOCK_MS = 60 * 1000;

const GRAPH_VERSION = "v23.0";
const FIELDS = "id,media_type,media_url,thumbnail_url,permalink,caption,timestamp";

type RawMedia = {
  id?: unknown;
  media_type?: unknown;
  media_url?: unknown;
  thumbnail_url?: unknown;
  permalink?: unknown;
  caption?: unknown;
  timestamp?: unknown;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

/**
 * Pure: turn Graph API media JSON into the minimal shape the UI needs.
 * Everything else (notably `paging`, whose URLs embed the access token) is dropped.
 */
export function normalizeMedia(raw: unknown): InstagramPost[] {
  const data = (raw as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  const posts: InstagramPost[] = [];
  for (const m of data as RawMedia[]) {
    if (!m || typeof m !== "object") continue;
    const isVideo = m.media_type === "VIDEO";
    const imageUrl = isVideo ? str(m.thumbnail_url) : str(m.media_url);
    const id = str(m.id);
    const permalink = str(m.permalink);
    if (!id || !imageUrl || !permalink) continue;
    const videoUrl = isVideo ? str(m.media_url) : "";
    posts.push({
      id,
      type: isVideo ? "video" : m.media_type === "CAROUSEL_ALBUM" ? "carousel" : "image",
      imageUrl,
      ...(videoUrl && { videoUrl }),
      permalink,
      caption: str(m.caption),
      timestamp: str(m.timestamp),
    });
    if (posts.length >= MAX_POSTS) break;
  }
  return posts;
}

export type CacheState = "fresh" | "stale" | "empty";

/** Pure: how should a cached row be treated at `now`? */
export function cacheState(row: { fetched_at: string } | null, now: number): CacheState {
  if (!row) return "empty";
  const fetched = Date.parse(row.fetched_at);
  if (Number.isNaN(fetched)) return "stale";
  return now - fetched < FRESH_MS ? "fresh" : "stale";
}

/** Fetch from Graph API. Errors are deliberately generic: they must never carry the URL or token. */
export async function fetchPosts(
  env: Pick<Env, "IG_TOKEN" | "IG_USER_ID">,
  fetchImpl: typeof fetch = fetch,
): Promise<InstagramPost[]> {
  if (!env.IG_TOKEN || !env.IG_USER_ID) throw new Error("Instagram is not configured");
  const url =
    `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(env.IG_USER_ID)}/media` +
    `?fields=${FIELDS}&limit=${MAX_POSTS}&access_token=${encodeURIComponent(env.IG_TOKEN)}`;
  let res: Response;
  try {
    res = await fetchImpl(url);
  } catch {
    throw new Error("Instagram request failed (network)");
  }
  if (!res.ok) throw new Error(`Instagram request failed (status ${res.status})`);
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new Error("Instagram returned invalid JSON");
  }
  return normalizeMedia(json);
}

interface CacheRow {
  payload: string;
  fetched_at: string;
  refreshing_at: string | null;
}

async function readCache(db: D1Database): Promise<CacheRow | null> {
  return db
    .prepare("SELECT payload, fetched_at, refreshing_at FROM instagram_cache WHERE id = 1")
    .first<CacheRow>();
}

async function writeCache(db: D1Database, posts: InstagramPost[], now: number) {
  await db
    .prepare(
      `INSERT INTO instagram_cache (id, payload, fetched_at, refreshing_at) VALUES (1, ?, ?, NULL)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at, refreshing_at = NULL`,
    )
    .bind(JSON.stringify(posts), new Date(now).toISOString())
    .run();
}

/** Try to become the single in-flight refresher. */
async function claimRefresh(db: D1Database, now: number): Promise<boolean> {
  const cutoff = new Date(now - REFRESH_LOCK_MS).toISOString();
  const res = await db
    .prepare(
      "UPDATE instagram_cache SET refreshing_at = ? WHERE id = 1 AND (refreshing_at IS NULL OR refreshing_at < ?)",
    )
    .bind(new Date(now).toISOString(), cutoff)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

function parsePosts(payload: string): InstagramPost[] | null {
  try {
    const v = JSON.parse(payload);
    return Array.isArray(v) ? (v as InstagramPost[]) : null;
  } catch {
    return null;
  }
}

export interface FeedDeps {
  env: Pick<Env, "DB" | "IG_TOKEN" | "IG_USER_ID">;
  waitUntil: (p: Promise<unknown>) => void;
  fetchImpl?: typeof fetch;
  now?: number;
}

export type FeedResult = { posts: InstagramPost[] } | { error: true };

async function refresh(deps: FeedDeps, now: number): Promise<InstagramPost[] | null> {
  try {
    const posts = await fetchPosts(deps.env, deps.fetchImpl);
    await writeCache(deps.env.DB, posts, now);
    return posts;
  } catch (err) {
    // Only our own generic messages are logged: never the URL, token or raw upstream error.
    console.error(err instanceof Error && err.message.startsWith("Instagram") ? err.message : "Instagram refresh failed");
    return null;
  }
}

/** Stale-while-revalidate on D1. */
export async function getFeed(deps: FeedDeps): Promise<FeedResult> {
  const now = deps.now ?? Date.now();
  const row = await readCache(deps.env.DB);
  const cached = row ? parsePosts(row.payload) : null;
  const state = cached ? cacheState(row, now) : "empty";

  if (cached && state === "fresh") return { posts: cached };

  if (cached && state === "stale") {
    if (await claimRefresh(deps.env.DB, now)) deps.waitUntil(refresh(deps, now));
    return { posts: cached };
  }

  const posts = await refresh(deps, now);
  return posts ? { posts } : { error: true };
}
