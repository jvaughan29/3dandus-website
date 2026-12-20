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
      // Let a phone on the LAN load dev JS chunks; otherwise the page never hydrates.
      allowedDevOrigins: ["172.20.10.*", "192.168.*.*", "10.0.*.*"],
      async rewrites() {
        return [
          { source: "/api/:path*", destination: "http://localhost:8787/api/:path*" },
          { source: "/media/:path*", destination: "http://localhost:8787/media/:path*" },
        ];
      },
    };
  }

  return { ...base, output: "export" };
}
