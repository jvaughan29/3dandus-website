import { siteSchema } from "../../shared/schema";
import { loadContent, NOW_SQL } from "./db";
import { missingMedia, readBody, rejected, stale } from "./http";
import { newAdminApp } from "./types";

export const siteRoutes = newAdminApp();

const respond = (site: NonNullable<Awaited<ReturnType<typeof loadContent>>["site"]>) => {
  const parsed = siteSchema.safeParse(site.data);
  return {
    site: parsed.success ? parsed.data : site.data,
    updatedAt: site.updatedAt,
    updatedBy: site.updatedBy,
  };
};

siteRoutes.get("/", async (c) => {
  const { site } = await loadContent(c.env.DB);
  return site ? c.json(respond(site)) : c.json({ error: "Site settings not found." }, 404);
});

siteRoutes.put("/", async (c) => {
  const body = await readBody(c, "site", siteSchema);
  if ("response" in body) return body.response;
  const data = body.value;

  const { site: existing } = await loadContent(c.env.DB);
  if (!existing) return c.json({ error: "Site settings not found." }, 404);
  if (body.updatedAt !== existing.updatedAt) return stale(c);

  const missing = await missingMedia(c.env, [data.hero.image, data.home.storyImage, data.about.storyImage]);
  if (missing.length) return rejected(c, { "hero.image": "An image could not be found. Choose it again." });

  await c.env.DB.prepare(`UPDATE site_settings SET data = ?, updated_at = ${NOW_SQL}, updated_by = ? WHERE id = 1`)
    .bind(JSON.stringify(data), c.get("adminEmail"))
    .run();
  const { site } = await loadContent(c.env.DB);
  return c.json(respond(site!));
});
