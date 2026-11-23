import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

// In development the site runs on `next dev` and /api/* is proxied to the
// local Worker (`wrangler dev`). Production builds are a plain static export.
export default function config(phase: string): NextConfig {
  const base: NextConfig = {
    images: { unoptimized: true },
    trailingSlash: false,
  };

  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return {
      ...base,
      async rewrites() {
        return [{ source: "/api/:path*", destination: "http://localhost:8787/api/:path*" }];
      },
    };
  }

  return { ...base, output: "export" };
}
