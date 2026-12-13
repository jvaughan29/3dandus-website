import { afterEach, describe, expect, it, vi } from "vitest";
import { FRESH_MS, MAX_POSTS, REFRESH_LOCK_MS, cacheState, getFeed, normalizeMedia, type InstagramPost } from "./instagram";

const FAKE_TOKEN = "EAAfake-test-token";
const NOW = Date.parse("2026-12-13T12:00:00Z");

function media(n: number, over: Record<string, unknown> = {}) {
  return {
    id: `id${n}`,
    media_type: "IMAGE",
    media_url: `https://cdn.example/img${n}.jpg`,
    permalink: `https://www.instagram.com/p/${n}/`,
    caption: `caption ${n}`,
    timestamp: "2026-12-01T00:00:00+0000",
    ...over,
  };
}

describe("normalizeMedia", () => {
  it("uses thumbnail_url for videos", () => {
    const [p] = normalizeMedia({ data: [media(1, { media_type: "VIDEO", media_url: "https://cdn.example/v.mp4", thumbnail_url: "https://cdn.example/t.jpg" })] });
    expect(p.type).toBe("video");
    expect(p.imageUrl).toBe("https://cdn.example/t.jpg");
    expect(p.videoUrl).toBe("https://cdn.example/v.mp4");
  });
  it("handles carousels and images", () => {
    const posts = normalizeMedia({ data: [media(1, { media_type: "CAROUSEL_ALBUM" }), media(2)] });
    expect(posts.map((p) => p.type)).toEqual(["carousel", "image"]);
    expect(posts[0].imageUrl).toBe("https://cdn.example/img1.jpg");
    expect(posts[0].videoUrl).toBeUndefined();
  });
  it("caps at MAX_POSTS and drops unusable items", () => {
    const data = [{ id: "x" }, ...Array.from({ length: MAX_POSTS + 20 }, (_, i) => media(i))];
    expect(normalizeMedia({ data })).toHaveLength(MAX_POSTS);
  });
  it("strips paging and unknown fields", () => {
    const out = JSON.stringify(
      normalizeMedia({ data: [media(1, { extra: "nope" })], paging: { next: `https://graph.facebook.com/x?access_token=${FAKE_TOKEN}` } }),
    );
    expect(out).not.toContain("paging");
    expect(out).not.toContain("access_token");
    expect(out).not.toContain("graph.facebook.com");
    expect(out).not.toContain("nope");
  });
  it("returns [] for garbage", () => {
    expect(normalizeMedia(null)).toEqual([]);
    expect(normalizeMedia({ data: "x" })).toEqual([]);
  });
});

describe("cacheState", () => {
  const at = (ms: number) => ({ fetched_at: new Date(NOW - ms).toISOString() });
  it("classifies rows", () => {
    expect(cacheState(null, NOW)).toBe("empty");
    expect(cacheState(at(FRESH_MS - 1000), NOW)).toBe("fresh");
    expect(cacheState(at(FRESH_MS + 1000), NOW)).toBe("stale");
    expect(cacheState({ fetched_at: "garbage" }, NOW)).toBe("stale");
  });
});

/** Minimal in-memory stand-in for the single-row instagram_cache table. */
function fakeDb(initial: { payload: string; fetched_at: string; refreshing_at: string | null } | null) {
  let row = initial;
  const db = {
    prepare(sql: string) {
      let args: unknown[] = [];
      const stmt = {
        bind(...a: unknown[]) {
          args = a;
          return stmt;
        },
        async first() {
          return row;
        },
        async run() {
          if (sql.startsWith("INSERT")) {
            row = { payload: args[0] as string, fetched_at: args[1] as string, refreshing_at: null };
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith("UPDATE")) {
            const [at, cutoff] = args as string[];
            if (row && (row.refreshing_at === null || row.refreshing_at < cutoff)) {
              row.refreshing_at = at;
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }
          throw new Error("unexpected sql");
        },
      };
      return stmt;
    },
  };
  return { db: db as unknown as D1Database, get row() { return row; } };
}

const cachedPosts: InstagramPost[] = [
  { id: "old", type: "image", imageUrl: "https://cdn.example/old.jpg", permalink: "https://www.instagram.com/p/old/", caption: "", timestamp: "" },
];
const cachedRow = (ageMs: number, refreshing_at: string | null = null) => ({
  payload: JSON.stringify(cachedPosts),
  fetched_at: new Date(NOW - ageMs).toISOString(),
  refreshing_at,
});

function setup(initial: ReturnType<typeof cachedRow> | null, fetchImpl: typeof fetch) {
  const d = fakeDb(initial);
  const pending: Promise<unknown>[] = [];
  const deps = {
    env: { DB: d.db, IG_TOKEN: FAKE_TOKEN, IG_USER_ID: "123" },
    waitUntil: (p: Promise<unknown>) => void pending.push(p),
    fetchImpl,
    now: NOW,
  };
  return { d, deps, pending };
}
const okFetch = () => vi.fn(async () => new Response(JSON.stringify({ data: [media(1)], paging: { next: "x" } }), { status: 200 })) as unknown as typeof fetch;

describe("getFeed", () => {
  afterEach(() => vi.restoreAllMocks());

  it("serves fresh cache without fetching", async () => {
    const f = okFetch();
    const { deps } = setup(cachedRow(1000), f);
    expect(await getFeed(deps)).toEqual({ posts: cachedPosts });
    expect(f).not.toHaveBeenCalled();
  });

  it("serves stale cache immediately and refreshes in background", async () => {
    const f = okFetch();
    const { d, deps, pending } = setup(cachedRow(FRESH_MS + 1000), f);
    expect(await getFeed(deps)).toEqual({ posts: cachedPosts });
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    expect(f).toHaveBeenCalledTimes(1);
    expect(JSON.parse(d.row!.payload)[0].id).toBe("id1");
    expect(d.row!.refreshing_at).toBeNull();
  });

  it("only one refresh in flight", async () => {
    const f = okFetch();
    const { deps, pending } = setup(cachedRow(FRESH_MS + 1000, new Date(NOW - REFRESH_LOCK_MS / 2).toISOString()), f);
    expect(await getFeed(deps)).toEqual({ posts: cachedPosts });
    expect(pending).toHaveLength(0);
    expect(f).not.toHaveBeenCalled();
  });

  it("fetches synchronously when the cache is empty", async () => {
    const f = okFetch();
    const { d, deps } = setup(null, f);
    const res = await getFeed(deps);
    expect("posts" in res && res.posts[0].id).toBe("id1");
    expect(d.row).not.toBeNull();
  });

  it("keeps serving the last good copy when upstream fails, without leaking the token", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn(async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const { d, deps, pending } = setup(cachedRow(FRESH_MS + 1000), f);
    expect(await getFeed(deps)).toEqual({ posts: cachedPosts });
    await Promise.all(pending);
    expect(JSON.parse(d.row!.payload)).toEqual(cachedPosts);
    expect(err).toHaveBeenCalled();
    expect(JSON.stringify(err.mock.calls)).not.toContain(FAKE_TOKEN);
    expect(JSON.stringify(err.mock.calls)).not.toContain("graph.facebook.com");
  });

  it("errors when upstream fails and nothing is cached", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const f = vi.fn(async () => {
      throw new Error(`boom https://graph.facebook.com/?access_token=${FAKE_TOKEN}`);
    }) as unknown as typeof fetch;
    const { deps } = setup(null, f);
    expect(await getFeed(deps)).toEqual({ error: true });
    expect(JSON.stringify(err.mock.calls)).not.toContain(FAKE_TOKEN);
  });
});
