import type { MiddlewareHandler } from "hono";
import { verifyAccessJwt, type JwksFetcher } from "./access";
import { colourRoutes } from "./colours";
import { createEmailRoutes } from "./emails";
import { mediaRoutes } from "./media";
import { orderRoutes } from "./orders";
import { pickupLinkRoutes } from "./pickup";
import { productRoutes } from "./products";
import { bumpChanged, createPublishRoutes } from "./publish";
import { siteRoutes } from "./site";
import { newAdminApp, type AdminApp } from "./types";

const isLocalHost = (hostname: string) => hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";

export const parseAllowedEmails = (raw: string | undefined) =>
  new Set((raw ?? "").split(/[,\s;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean));

/** Everything under /api/admin requires a signed-in, allow-listed admin. Fails closed. */
export function createAdminApp(options: { fetchJwks?: JwksFetcher; now?: () => number; fetchGithub?: typeof fetch; fetchResend?: typeof fetch } = {}): AdminApp {
  const admin = newAdminApp();

  admin.use("*", async (c, next) => {
    const env = c.env;
    const hostname = new URL(c.req.url).hostname;

    // Local development has no Access; DEV_ADMIN_EMAIL stands in, for requests to localhost only.
    if (env.DEV_ADMIN_EMAIL && isLocalHost(hostname)) {
      c.set("adminEmail", env.DEV_ADMIN_EMAIL.toLowerCase());
      return next();
    }

    if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
      return c.json({ error: "The admin portal isn't configured yet." }, 503);
    }
    const email = await verifyAccessJwt(
      c.req.header("cf-access-jwt-assertion"),
      { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD },
      options.fetchJwks,
      options.now?.(),
    );
    if (!email) return c.json({ error: "Not signed in." }, 401);
    if (!parseAllowedEmails(env.ALLOWED_EMAILS).has(email)) {
      return c.json({ error: "This email address isn't allowed to use the admin portal." }, 403);
    }
    c.set("adminEmail", email);
    return next();
  });

  // Access cookies are sent on cross-site requests too, so changes must come from our own origin.
  admin.use("*", async (c, next) => {
    if (c.req.method === "GET" || c.req.method === "HEAD") return next();
    const origin = c.req.header("origin");
    if (!origin) return c.json({ error: "Missing Origin." }, 403);
    let ok = false;
    try {
      const o = new URL(origin);
      ok = o.origin === new URL(c.env.SITE_URL).origin || (isLocalHost(o.hostname) && isLocalHost(new URL(c.req.url).hostname));
    } catch {}
    if (!ok) return c.json({ error: "Cross-site request refused." }, 403);
    return next();
  });

  admin.get("/me", (c) => c.json({ email: c.get("adminEmail") }));

  // Successful edits to published content mark the site as having unpublished changes.
  const markChanged: MiddlewareHandler = async (c, next) => {
    await next();
    if (c.req.method !== "GET" && c.res.status < 400) await bumpChanged(c.env.DB);
  };
  for (const path of ["/colours", "/products", "/site"]) admin.use(`${path}/*`, markChanged);

  admin.route("/colours", colourRoutes);
  admin.route("/products", productRoutes);
  admin.route("/site", siteRoutes);
  admin.route("/media", mediaRoutes);
  admin.route("/orders", orderRoutes);
  admin.route("/pickup-links", pickupLinkRoutes);
  admin.route("/emails", createEmailRoutes(options.fetchResend));
  admin.route("/publish", createPublishRoutes(options.fetchGithub));

  return admin;
}
