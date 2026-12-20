import { Hono } from "hono";
import { pickupStatus } from "../shared/pickup";
import type { Env } from "./env";

export interface PickupLinkRow {
  id: number;
  address: string;
}

const MESSAGES = {
  invalid: "This pickup link isn't valid.",
  used: "This pickup link has already been used.",
  expired: "This pickup link has expired.",
};

export async function findPickupLink(db: D1Database, token: string): Promise<{ link: PickupLinkRow } | { error: string }> {
  if (token.length < 16 || token.length > 100) return { error: MESSAGES.invalid };
  const row = await db
    .prepare("SELECT id, address, expires_at, revoked_at, used_at FROM pickup_links WHERE token = ?")
    .bind(token)
    .first<{ id: number; address: string; expires_at: string; revoked_at: string | null; used_at: string | null }>();
  if (!row) return { error: MESSAGES.invalid };

  const status = pickupStatus({ expiresAt: row.expires_at, revokedAt: row.revoked_at, usedAt: row.used_at });
  if (status === "active") return { link: { id: row.id, address: row.address } };
  return { error: status === "revoked" ? MESSAGES.invalid : MESSAGES[status] };
}

export const pickupRoutes = new Hono<{ Bindings: Env }>();

pickupRoutes.get("/:token", async (c) => {
  c.header("Cache-Control", "no-store");
  const found = await findPickupLink(c.env.DB, c.req.param("token"));
  return "error" in found ? c.json({ error: found.error }, 404) : c.json({ ok: true });
});
