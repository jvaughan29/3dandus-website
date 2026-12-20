import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearJwksCache, verifyAccessJwt } from "./access";
import { createAdminApp, parseAllowedEmails } from "./index";
import type { Env } from "../env";

const TEAM = "team.cloudflareaccess.com";
const AUD = "app-aud-tag";
const NOW = 1_800_000_000_000;

const enc = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toB64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;
let publicJwk: JsonWebKey & { kid: string };

async function keypair() {
  return (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
}

async function sign(claims: object, key = privateKey, header: object = { alg: "RS256", kid: "k1" }) {
  const body = `${enc(header)}.${enc(claims)}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(body));
  return `${body}.${toB64url(sig)}`;
}

const goodClaims = (over: object = {}) => ({ aud: [AUD], iss: `https://${TEAM}`, exp: NOW / 1000 + 600, email: "Ann@Example.com", ...over });
const fetcher = async () => [publicJwk];

beforeAll(async () => {
  const pair = await keypair();
  privateKey = pair.privateKey;
  otherPrivateKey = (await keypair()).privateKey;
  publicJwk = { ...((await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey), kid: "k1" };
});
beforeEach(() => clearJwksCache());

describe("verifyAccessJwt", () => {
  const cfg = { teamDomain: TEAM, aud: AUD };

  it("returns the lower-cased email for a valid token", async () => {
    expect(await verifyAccessJwt(await sign(goodClaims()), cfg, fetcher, NOW)).toBe("ann@example.com");
  });
  it("rejects a missing, malformed or unsigned token", async () => {
    expect(await verifyAccessJwt(undefined, cfg, fetcher, NOW)).toBeNull();
    expect(await verifyAccessJwt("a.b", cfg, fetcher, NOW)).toBeNull();
    expect(await verifyAccessJwt(await sign(goodClaims(), privateKey, { alg: "none", kid: "k1" }), cfg, fetcher, NOW)).toBeNull();
  });
  it("rejects a token signed by a different key", async () => {
    expect(await verifyAccessJwt(await sign(goodClaims(), otherPrivateKey), cfg, fetcher, NOW)).toBeNull();
  });
  it("rejects an unknown key id", async () => {
    expect(await verifyAccessJwt(await sign(goodClaims(), privateKey, { alg: "RS256", kid: "nope" }), cfg, fetcher, NOW)).toBeNull();
  });
  it("rejects expired tokens, wrong audience and wrong issuer", async () => {
    expect(await verifyAccessJwt(await sign(goodClaims({ exp: NOW / 1000 - 1 })), cfg, fetcher, NOW)).toBeNull();
    expect(await verifyAccessJwt(await sign(goodClaims({ aud: ["other"] })), cfg, fetcher, NOW)).toBeNull();
    expect(await verifyAccessJwt(await sign(goodClaims({ iss: "https://evil.example.com" })), cfg, fetcher, NOW)).toBeNull();
  });
  it("rejects when the app isn't configured", async () => {
    expect(await verifyAccessJwt(await sign(goodClaims()), { teamDomain: "", aud: AUD }, fetcher, NOW)).toBeNull();
  });
});

describe("parseAllowedEmails", () => {
  it("splits on commas, spaces and semicolons, ignoring case", () => {
    expect([...parseAllowedEmails(" A@x.com, b@x.com;C@X.com ")]).toEqual(["a@x.com", "b@x.com", "c@x.com"]);
    expect(parseAllowedEmails(undefined).size).toBe(0);
  });
});

describe("admin API", () => {
  const baseEnv = { SITE_URL: "https://shop.example.com", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ALLOWED_EMAILS: "ann@example.com" } as unknown as Env;
  const app = () => createAdminApp({ fetchJwks: fetcher, now: () => NOW });
  const call = (path: string, init: RequestInit = {}, env: Partial<Env> = {}, host = "https://shop.example.com") =>
    app().request(host + path, init, { ...baseEnv, ...env });

  it("lets an allow-listed signed-in admin through", async () => {
    const res = await call("/me", { headers: { "cf-access-jwt-assertion": await sign(goodClaims()) } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: "ann@example.com" });
  });
  it("401s without a token", async () => {
    expect((await call("/me")).status).toBe(401);
  });
  it("403s a valid Access login that isn't on the allow-list", async () => {
    const res = await call("/me", { headers: { "cf-access-jwt-assertion": await sign(goodClaims({ email: "eve@example.com" })) } });
    expect(res.status).toBe(403);
  });
  it("fails closed when the allow-list is empty or Access isn't configured", async () => {
    const headers = { "cf-access-jwt-assertion": await sign(goodClaims()) };
    expect((await call("/me", { headers }, { ALLOWED_EMAILS: "" })).status).toBe(403);
    expect((await call("/me", { headers }, { ACCESS_AUD: "" })).status).toBe(503);
  });
  it("only honours the dev bypass for localhost", async () => {
    const dev = { DEV_ADMIN_EMAIL: "dev@example.com" };
    expect((await call("/me", {}, dev, "http://localhost:8787")).status).toBe(200);
    expect((await call("/me", {}, dev, "https://shop.example.com")).status).toBe(401);
  });
  it("refuses changes that don't come from the site's own origin", async () => {
    const headers = { "cf-access-jwt-assertion": await sign(goodClaims()) };
    // /me is GET-only: a POST that passes the checks gets a 404.
    expect((await call("/me", { method: "POST", headers })).status).toBe(403);
    expect((await call("/me", { method: "POST", headers: { ...headers, origin: "https://evil.example.com" } })).status).toBe(403);
    expect((await call("/me", { method: "POST", headers: { ...headers, origin: "https://shop.example.com" } })).status).toBe(404);
  });
});
