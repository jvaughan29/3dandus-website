import { colourInputSchema } from "../../shared/schema";
import { slugify } from "../../shared/slug";
import { loadContent, NOW_SQL } from "./db";
import { notFound, readBody, rejected, stale, type Ctx } from "./http";
import { newAdminApp } from "./types";

export const colourRoutes = newAdminApp();

async function listColours(c: Ctx) {
  const { colours, products } = await loadContent(c.env.DB);
  return colours.map((colour) => ({
    ...colour,
    usedBy: products.filter((p) => p.colourIds.includes(colour.id)).map((p) => ({ slug: p.slug, name: p.name })),
  }));
}

colourRoutes.get("/", async (c) => c.json({ colours: await listColours(c) }));

colourRoutes.post("/", async (c) => {
  const body = await readBody(c, "colour", colourInputSchema);
  if ("response" in body) return body.response;
  const colour = body.value;

  const id = slugify(colour.name);
  if (!id) return rejected(c, { name: "Use letters or numbers in the name" });
  const { colours } = await loadContent(c.env.DB);
  if (colours.some((x) => x.id === id || x.name.toLowerCase() === colour.name.toLowerCase())) {
    return rejected(c, { name: "A colour with this name already exists" }, 409);
  }

  await c.env.DB.prepare(
    "INSERT INTO colours (id, name, hex, hex2, sort_order, updated_by) VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 10 FROM colours), ?)",
  )
    .bind(id, colour.name, colour.hex, colour.hex2 ?? null, c.get("adminEmail"))
    .run();
  return c.json({ colours: await listColours(c) }, 201);
});

colourRoutes.put("/:id", async (c) => {
  const id = c.req.param("id");
  const body = await readBody(c, "colour", colourInputSchema);
  if ("response" in body) return body.response;
  const colour = body.value;

  const { colours } = await loadContent(c.env.DB);
  const existing = colours.find((x) => x.id === id);
  if (!existing) return notFound(c, "Colour");
  if (body.updatedAt !== existing.updatedAt) return stale(c);
  if (colours.some((x) => x.id !== id && x.name.toLowerCase() === colour.name.toLowerCase())) {
    return rejected(c, { name: "A colour with this name already exists" }, 409);
  }

  await c.env.DB.prepare(`UPDATE colours SET name = ?, hex = ?, hex2 = ?, updated_at = ${NOW_SQL}, updated_by = ? WHERE id = ?`)
    .bind(colour.name, colour.hex, colour.hex2 ?? null, c.get("adminEmail"), id)
    .run();
  return c.json({ colours: await listColours(c) });
});

colourRoutes.delete("/:id", async (c) => {
  const id = c.req.param("id");
  const { colours, products } = await loadContent(c.env.DB);
  if (!colours.some((x) => x.id === id)) return notFound(c, "Colour");
  const users = products.filter((p) => p.colourIds.includes(id));
  if (users.length) {
    return c.json({ error: `This colour is used by ${users.map((p) => p.name).join(", ")}. Remove it from those products first.` }, 409);
  }
  await c.env.DB.prepare("DELETE FROM colours WHERE id = ?").bind(id).run();
  return c.json({ colours: await listColours(c) });
});
