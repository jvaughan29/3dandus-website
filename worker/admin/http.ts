import type { Context } from "hono";
import type { ZodType } from "zod";
import { fieldErrors } from "../../shared/form";
import type { Env } from "../env";
import type { AdminVariables } from "./types";

export type Ctx = Context<{ Bindings: Env; Variables: AdminVariables }>;

export const STALE = "Someone else changed this after you opened it. Reload the page to see their version.";

export const notFound = (c: Ctx, what: string) => c.json({ error: `${what} not found.` }, 404);
export const stale = (c: Ctx) => c.json({ error: STALE, code: "conflict" }, 409);
export const rejected = (c: Ctx, fields: Record<string, string>, status: 400 | 409 = 400) =>
  c.json({ error: Object.values(fields)[0] ?? "Some fields need attention.", fields }, status);

/** Parses `{ [key]: <schema>, updatedAt? }` bodies. Returns the parsed value or a ready-made error response. */
export async function readBody<T>(
  c: Ctx,
  key: string,
  schema: ZodType<T>,
): Promise<{ value: T; updatedAt?: string } | { response: Response }> {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || !(key in body)) return { response: c.json({ error: "Invalid request." }, 400) };
  const parsed = schema.safeParse(body[key]);
  if (!parsed.success) {
    return { response: rejected(c, fieldErrors(parsed.error)) };
  }
  return { value: parsed.data, updatedAt: typeof body.updatedAt === "string" ? body.updatedAt : undefined };
}

export async function missingMedia(env: Env, keys: (string | null)[]): Promise<string[]> {
  const unique = [...new Set(keys.filter((k): k is string => !!k))];
  const found = await Promise.all(unique.map((k) => env.MEDIA.head(k)));
  return unique.filter((_, i) => !found[i]);
}
