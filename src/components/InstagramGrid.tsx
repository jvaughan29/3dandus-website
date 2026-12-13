"use client";

import { useEffect, useRef, useState } from "react";
import { FaClone, FaPlay } from "react-icons/fa6";

interface Post {
  id: string;
  type: "image" | "video" | "carousel";
  imageUrl: string;
  videoUrl?: string;
  permalink: string;
  caption: string;
  timestamp: string;
}

// Instagram's API doesn't give image sizes, so tile shape follows the post type:
// reels are 9:16, photos and carousels are Instagram's 4:5 portrait.
const ASPECT = { video: 9 / 16, image: 4 / 5, carousel: 4 / 5 } as const;

function altText(caption: string) {
  const clean = caption.replace(/\s+/g, " ").trim();
  if (!clean) return "Instagram post from 3D&Us";
  return clean.length > 120 ? `${clean.slice(0, 117)}…` : clean;
}

/** Same breakpoints as the product grid. */
function useColumnCount() {
  const [n, setN] = useState(4);
  useEffect(() => {
    const update = () => setN(window.innerWidth <= 560 ? 2 : window.innerWidth <= 1000 ? 3 : 4);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return n;
}

/** Masonry: each post goes to the shortest column, so order still reads left-to-right, top-to-bottom. */
function distribute(posts: Post[], count: number): Post[][] {
  const cols: Post[][] = Array.from({ length: count }, () => []);
  const heights = new Array<number>(count).fill(0);
  for (const p of posts) {
    const i = heights.indexOf(Math.min(...heights));
    cols[i].push(p);
    heights[i] += 1 / ASPECT[p.type];
  }
  return cols;
}

const MAX_PLAYING = 3;
const BATCH = 12;

/**
 * Reels play only while mostly on screen, at most MAX_PLAYING at once (the ones nearest the
 * middle of the viewport). Skipped entirely for reduced-motion and data-saver users.
 */
const reels = (() => {
  const eligible = new Set<HTMLVideoElement>();
  let io: IntersectionObserver | null = null;
  const reconcile = () => {
    const mid = window.innerHeight / 2;
    const dist = (v: HTMLVideoElement) => {
      const r = v.getBoundingClientRect();
      return Math.abs(r.top + r.height / 2 - mid);
    };
    const winners = new Set([...eligible].sort((a, b) => dist(a) - dist(b)).slice(0, MAX_PLAYING));
    for (const v of observed) {
      if (winners.has(v)) v.play().catch(() => {});
      else v.pause();
    }
  };
  const observed = new Set<HTMLVideoElement>();
  return {
    add(v: HTMLVideoElement) {
      io ??= new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const v = e.target as HTMLVideoElement;
            if (e.isIntersecting && e.intersectionRatio >= 0.6) eligible.add(v);
            else eligible.delete(v);
          }
          reconcile();
        },
        { threshold: [0, 0.6] },
      );
      observed.add(v);
      io.observe(v);
    },
    remove(v: HTMLVideoElement) {
      io?.unobserve(v);
      observed.delete(v);
      eligible.delete(v);
      reconcile();
    },
  };
})();

function canAutoplay() {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !conn?.saveData;
}

function Tile({ post }: { post: Post }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoOk, setVideoOk] = useState(true);
  const [imageOk, setImageOk] = useState(true);
  const showVideo = post.type === "video" && !!post.videoUrl && videoOk;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !canAutoplay()) return;
    reels.add(video);
    return () => reels.remove(video);
  }, [showVideo]);

  // Image links expire if the feed hasn't refreshed for days: hide the tile rather than show a hole.
  if (!imageOk) return null;

  return (
    <a
      className="insta__tile"
      style={{ aspectRatio: ASPECT[post.type] }}
      href={post.permalink}
      target="_blank"
      rel="noopener noreferrer"
    >
      {showVideo ? (
        <video
          ref={videoRef}
          src={post.videoUrl}
          poster={post.imageUrl}
          muted
          loop
          playsInline
          preload="none"
          aria-label={altText(post.caption)}
          onError={() => setVideoOk(false)}
        />
      ) : (
        <img src={post.imageUrl} alt={altText(post.caption)} loading="lazy" onError={() => setImageOk(false)} />
      )}
      {post.type !== "image" && (
        <span className="insta__badge" aria-hidden="true">
          {post.type === "video" ? <FaPlay /> : <FaClone />}
        </span>
      )}
      {post.caption && (
        <span className="insta__caption" aria-hidden="true">
          {post.caption}
        </span>
      )}
    </a>
  );
}

export function InstagramGrid({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | { status: "ok"; posts: Post[] }>({
    status: "loading",
  });
  const columnCount = useColumnCount();
  const [shown, setShown] = useState(BATCH);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/instagram", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { posts?: Post[] }) => setState({ status: "ok", posts: data.posts ?? [] }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ status: "error" });
      });
    return () => ctrl.abort();
  }, []);

  const total = state.status === "ok" ? state.posts.length : 0;
  // Infinite scroll over the already-fetched list: reveal another batch when the end nears the viewport.
  // Re-created after each reveal so it fires again if the sentinel is still in range.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || shown >= total) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + BATCH), {
      rootMargin: "800px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, total]);

  const empty = state.status === "error" || (state.status === "ok" && state.posts.length === 0);

  return (
    <div className="insta">
      {empty ? (
        <p className="muted">We couldn’t load our latest posts just now. Come and see them on Instagram instead.</p>
      ) : (
        <div className="insta__grid" aria-busy={state.status === "loading"}>
          {(state.status === "ok"
            ? distribute(state.posts.slice(0, shown), columnCount)
            : distribute(
                Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, type: i % 3 === 1 ? "video" : "image" }) as Post),
                columnCount,
              )
          ).map((col, i) => (
            <div key={i} className="insta__col">
              {col.map((p) =>
                state.status === "ok" ? (
                  <Tile key={p.id} post={p} />
                ) : (
                  <div key={p.id} className="insta__tile insta__skeleton" style={{ aspectRatio: ASPECT[p.type] }} />
                ),
              )}
            </div>
          ))}
        </div>
      )}
      <div ref={sentinel} className="insta__sentinel" aria-hidden="true" />
      {children}
    </div>
  );
}
