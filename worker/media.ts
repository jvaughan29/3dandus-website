import type { Context } from "hono";
import type { Env } from "./env";

// Keys are unique per upload, so responses can be cached forever.
export async function handleMedia(c: Context<{ Bindings: Env }>) {
  const key = decodeURIComponent(new URL(c.req.url).pathname.slice("/media/".length));
  if (!key || key.split("/").some((part) => part === ".." || part === "")) return c.notFound();

  const object = await c.env.MEDIA.get(key);
  if (!object) return c.notFound();

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");

  if (c.req.header("if-none-match") === object.httpEtag) return new Response(null, { status: 304, headers });
  return new Response(object.body, { headers });
}
