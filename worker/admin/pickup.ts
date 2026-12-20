import { pickupLinkInputSchema, pickupStatus, type AdminPickupLink } from "../../shared/pickup";
import { NOW_SQL } from "./db";
import { notFound, readBody } from "./http";
import { newAdminApp } from "./types";

export const pickupLinkRoutes = newAdminApp();

interface LinkRow {
  id: number;
  token: string;
  label: string;
  address: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  used_at: string | null;
}

const COLUMNS = "id, token, label, address, created_at, expires_at, revoked_at, used_at";
const LIST_LIMIT = 200;

function toLink(row: LinkRow): AdminPickupLink {
  const link = { expiresAt: row.expires_at, revokedAt: row.revoked_at, usedAt: row.used_at };
  return {
    id: row.id,
    token: row.token,
    label: row.label,
    address: row.address,
    createdAt: row.created_at,
    ...link,
    status: pickupStatus(link),
  };
}

async function listLinks(db: D1Database) {
  const { results } = await db.prepare(`SELECT ${COLUMNS} FROM pickup_links ORDER BY id DESC LIMIT ${LIST_LIMIT}`).all<LinkRow>();
  return results.map(toLink);
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}

pickupLinkRoutes.get("/", async (c) => c.json({ links: await listLinks(c.env.DB) }));

pickupLinkRoutes.post("/", async (c) => {
  const body = await readBody(c, "link", pickupLinkInputSchema);
  if ("response" in body) return body.response;
  const { label, address, expiresInDays } = body.value;

  const token = newToken();
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();
  await c.env.DB.prepare("INSERT INTO pickup_links (token, label, address, created_by, expires_at) VALUES (?, ?, ?, ?, ?)")
    .bind(token, label, address, c.get("adminEmail"), expiresAt)
    .run();

  const links = await listLinks(c.env.DB);
  return c.json({ links, created: links.find((l) => l.token === token) }, 201);
});

pickupLinkRoutes.post("/:id/revoke", async (c) => {
  const id = Number(c.req.param("id"));
  const row = Number.isInteger(id)
    ? await c.env.DB.prepare(`SELECT ${COLUMNS} FROM pickup_links WHERE id = ?`).bind(id).first<LinkRow>()
    : null;
  if (!row) return notFound(c, "Pickup link");

  const { status } = toLink(row);
  if (status !== "active") return c.json({ error: `This link is already ${status}.` }, 409);

  await c.env.DB.prepare(`UPDATE pickup_links SET revoked_at = ${NOW_SQL} WHERE id = ?`).bind(id).run();
  return c.json({ links: await listLinks(c.env.DB) });
});
