"use client";

import { useEffect, useState } from "react";
import { FaPlay } from "react-icons/fa6";

interface Post {
  id: string;
  type: "image" | "video" | "carousel";
  imageUrl: string;
  permalink: string;
  caption: string;
  timestamp: string;
}

function altText(caption: string) {
  const clean = caption.replace(/\s+/g, " ").trim();
  if (!clean) return "Instagram post from 3D&Us";
  return clean.length > 120 ? `${clean.slice(0, 117)}…` : clean;
}

export function InstagramGrid({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | { status: "ok"; posts: Post[] }>({
    status: "loading",
  });

  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/instagram", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad status"))))
      .then((data: { posts?: Post[] }) => setState({ status: "ok", posts: data.posts ?? [] }))
      .catch((err) => {
        if (!ctrl.signal.aborted) setState({ status: "error" });
        void err;
      });
    return () => ctrl.abort();
  }, []);

  const empty = state.status === "error" || (state.status === "ok" && state.posts.length === 0);

  return (
    <div className="insta">
      {empty ? (
        <p className="muted">We couldn’t load our latest posts just now. Come and see them on Instagram instead.</p>
      ) : (
        <div className="insta__grid" aria-busy={state.status === "loading"}>
          {state.status === "loading"
            ? Array.from({ length: 12 }, (_, i) => <div key={i} className="insta__tile insta__skeleton" />)
            : state.posts.map((p) => (
                <a key={p.id} className="insta__tile" href={p.permalink} target="_blank" rel="noopener noreferrer">
                  <img src={p.imageUrl} alt={altText(p.caption)} loading="lazy" />
                  {p.type === "video" && (
                    <span className="insta__badge" aria-hidden="true">
                      <FaPlay />
                    </span>
                  )}
                </a>
              ))}
        </div>
      )}
      {children}
    </div>
  );
}
