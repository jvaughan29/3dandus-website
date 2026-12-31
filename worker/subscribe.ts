import { Hono } from "hono";
import { subscribeRequestSchema } from "../shared/newsletter";
import type { Env } from "./env";
import { subscribeContact } from "./resend";

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

async function verifyTurnstile(
  secret: string,
  token: string,
  remoteIp: string | null,
  fetchImpl: typeof fetch,
): Promise<boolean> {
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  const res = await fetchImpl(TURNSTILE_VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });
  if (!res.ok) return false;
  const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
  return Boolean(data?.success);
}

export function createSubscribeRoutes(fetchImpl: typeof fetch = fetch) {
  const routes = new Hono<{ Bindings: Env }>();

  routes.get("/config", (c) => {
    c.header("Cache-Control", "public, max-age=300");
    const enabled = Boolean(c.env.TURNSTILE_SITE_KEY?.trim() && c.env.TURNSTILE_SECRET_KEY?.trim());
    return c.json({ turnstileSiteKey: enabled ? c.env.TURNSTILE_SITE_KEY!.trim() : null });
  });

  routes.post("/", async (c) => {
    const parsed = subscribeRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: parsed.error.issues[0]?.message ?? "Please enter a valid email address." }, 400);
    }

    const { email, source, website, turnstileToken } = parsed.data;
    if (website) return c.json({ ok: true }); // Honeypot tripped: pretend success.

    const secret = c.env.TURNSTILE_SECRET_KEY?.trim();
    if (secret) {
      if (!turnstileToken) {
        return c.json({ error: "Please complete the verification check and try again." }, 400);
      }
      const ok = await verifyTurnstile(secret, turnstileToken, c.req.header("cf-connecting-ip") ?? null, fetchImpl).catch(() => false);
      if (!ok) {
        return c.json({ error: "Verification failed. Please reload and try again." }, 400);
      }
    }

    try {
      await subscribeContact(c.env, email, source, fetchImpl);
    } catch (err) {
      console.error("Subscribe failed", err);
      return c.json({ error: "We couldn't subscribe you right now. Please try again shortly." }, 502);
    }
    return c.json({ ok: true });
  });

  return routes;
}
