// Verifies the signed token (Cf-Access-Jwt-Assertion) Cloudflare Access attaches to requests it lets through.

export interface AccessConfig {
  /** e.g. "yourteam.cloudflareaccess.com" */
  teamDomain: string;
  /** Audience tag of the Access application */
  aud: string;
}

interface Jwk extends JsonWebKey {
  kid?: string;
}
export type JwksFetcher = (teamDomain: string) => Promise<Jwk[]>;

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const decodeJson = (s: string) => JSON.parse(new TextDecoder().decode(b64url(s)));

export const fetchJwks: JwksFetcher = async (teamDomain) => {
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access certs request failed: ${res.status}`);
  return ((await res.json()) as { keys: Jwk[] }).keys;
};

// Cached for an hour; refetched when a token names an unknown key.
const JWKS_TTL_MS = 60 * 60 * 1000;
const jwksCache = new Map<string, { keys: Jwk[]; fetchedAt: number }>();

async function keyFor(kid: string, teamDomain: string, fetcher: JwksFetcher, now: number): Promise<Jwk | undefined> {
  const cached = jwksCache.get(teamDomain);
  const fresh = cached && now - cached.fetchedAt < JWKS_TTL_MS ? cached.keys.find((k) => k.kid === kid) : undefined;
  if (fresh) return fresh;
  const keys = await fetcher(teamDomain);
  jwksCache.set(teamDomain, { keys, fetchedAt: now });
  return keys.find((k) => k.kid === kid);
}

export const clearJwksCache = () => jwksCache.clear();

/** The signed-in email, or null if the token is missing, invalid or for another application. */
export async function verifyAccessJwt(
  token: string | undefined | null,
  config: AccessConfig,
  fetcher: JwksFetcher = fetchJwks,
  now = Date.now(),
): Promise<string | null> {
  if (!token || !config.teamDomain || !config.aud) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const header = decodeJson(parts[0]) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || !header.kid) return null;

    const jwk = await keyFor(header.kid, config.teamDomain, fetcher, now);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!valid) return null;

    const claims = decodeJson(parts[1]) as { aud?: string | string[]; iss?: string; exp?: number; nbf?: number; email?: string };
    const seconds = Math.floor(now / 1000);
    if (typeof claims.exp !== "number" || claims.exp <= seconds) return null;
    if (typeof claims.nbf === "number" && claims.nbf > seconds) return null;
    if (claims.iss !== `https://${config.teamDomain}`) return null;
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audiences.includes(config.aud)) return null;
    return typeof claims.email === "string" && claims.email ? claims.email.toLowerCase() : null;
  } catch {
    return null;
  }
}
