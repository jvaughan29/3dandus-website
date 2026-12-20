import { beforeEach, describe, expect, it } from "vitest";
import type { Env } from "../env";
import { findPickupLink, pickupRoutes } from "../pickup";
import { createAdminApp } from "./index";
import { createTestDb } from "./test-db";

let env: Env;
let sqlite: ReturnType<typeof createTestDb>["sqlite"];

beforeEach(() => {
  const test = createTestDb();
  sqlite = test.sqlite;
  env = { DB: test.db, SITE_URL: "https://shop.example.com", DEV_ADMIN_EMAIL: "dev@example.com" } as unknown as Env;
});

async function call(path: string, method = "GET", body?: unknown) {
  const res = await createAdminApp().request(
    `http://localhost/pickup-links${path}`,
    { method, headers: { origin: "http://localhost:3000", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) },
    env,
  );
  return { status: res.status, json: (await res.json()) as any };
}

const input = (over: object = {}) => ({ label: "Sam", address: "Level 2 pigeonholes\n1 Example St", expiresInDays: 7, ...over });
const create = async (over: object = {}) => (await call("", "POST", { link: input(over) })).json.created;

describe("pickup links (admin)", () => {
  it("creates a link with a random token and the expiry asked for", async () => {
    const res = await call("", "POST", { link: input({ expiresInDays: 3 }) });
    expect(res.status).toBe(201);
    const link = res.json.created;
    expect(link).toMatchObject({ label: "Sam", status: "active", usedAt: null, revokedAt: null });
    expect(link.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const days = (Date.parse(link.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(2.99);
    expect(days).toBeLessThanOrEqual(3);
    expect((await create()).token).not.toBe(link.token);
    expect((await call("")).json.links).toHaveLength(2);
  });

  it("rejects missing fields and out-of-range expiry", async () => {
    const blank = await call("", "POST", { link: input({ label: " ", address: "" }) });
    expect(blank.status).toBe(400);
    expect(Object.keys(blank.json.fields)).toEqual(["label", "address"]);
    expect((await call("", "POST", { link: input({ expiresInDays: 0 }) })).status).toBe(400);
    expect((await call("", "POST", { link: input({ expiresInDays: 90 }) })).status).toBe(400);
  });

  it("revokes an active link once", async () => {
    const link = await create();
    const revoked = await call(`/${link.id}/revoke`, "POST");
    expect(revoked.status).toBe(200);
    expect(revoked.json.links[0]).toMatchObject({ id: link.id, status: "revoked" });
    expect((await call(`/${link.id}/revoke`, "POST")).status).toBe(409);
    expect((await call("/999/revoke", "POST")).status).toBe(404);
    expect((await call("/abc/revoke", "POST")).status).toBe(404);
  });

  it("reports expired and used links", async () => {
    const expired = await create();
    const used = await create();
    sqlite.prepare("UPDATE pickup_links SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(expired.id);
    sqlite.prepare("UPDATE pickup_links SET used_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").run(used.id);
    const statuses = Object.fromEntries((await call("")).json.links.map((l: any) => [l.id, l.status]));
    expect(statuses).toEqual({ [expired.id]: "expired", [used.id]: "used" });
    expect((await call(`/${used.id}/revoke`, "POST")).status).toBe(409);
  });
});

describe("pickup links (customer side)", () => {
  it("accepts an active link and returns its address", async () => {
    const link = await create();
    const found = await findPickupLink(env.DB, link.token);
    expect(found).toEqual({ link: { id: link.id, address: "Level 2 pigeonholes\n1 Example St" } });
  });

  it("refuses unknown, revoked, expired and used links", async () => {
    const revoked = await create();
    const expired = await create();
    const used = await create();
    await call(`/${revoked.id}/revoke`, "POST");
    sqlite.prepare("UPDATE pickup_links SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(expired.id);
    sqlite.prepare("UPDATE pickup_links SET used_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").run(used.id);

    expect(await findPickupLink(env.DB, "x".repeat(32))).toEqual({ error: "This pickup link isn't valid." });
    expect(await findPickupLink(env.DB, "short")).toEqual({ error: "This pickup link isn't valid." });
    expect(await findPickupLink(env.DB, revoked.token)).toEqual({ error: "This pickup link isn't valid." });
    expect(await findPickupLink(env.DB, expired.token)).toEqual({ error: "This pickup link has expired." });
    expect(await findPickupLink(env.DB, used.token)).toEqual({ error: "This pickup link has already been used." });
  });

  it("serves a public check that never reveals the address", async () => {
    const link = await create();
    const ok = await pickupRoutes.request(`/${link.token}`, {}, env);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(await ok.json()).toEqual({ ok: true });
    expect((await pickupRoutes.request(`/${"x".repeat(32)}`, {}, env)).status).toBe(404);
  });
});
