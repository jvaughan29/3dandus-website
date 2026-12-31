import { describe, expect, it } from "vitest";
import type { Env } from "./env";
import { createSubscribeRoutes } from "./subscribe";

function makeEnv(over: Partial<Env> = {}): Env {
  return {
    SITE_URL: "https://3dandus.com.au",
    RESEND_API_KEY: "re_test_123",
    RESEND_SEGMENT_ID: "seg_abc",
    ...over,
  } as Env;
}

describe("public subscribe routes", () => {
  it("exposes turnstileSiteKey config only when both site and secret keys are set", async () => {
    const app = createSubscribeRoutes();
    const unset = await app.request("/config", {}, makeEnv());
    expect(unset.status).toBe(200);
    expect(await unset.json()).toEqual({ turnstileSiteKey: null });

    const siteOnly = await app.request("/config", {}, makeEnv({ TURNSTILE_SITE_KEY: "0xsite" }));
    expect(await siteOnly.json()).toEqual({ turnstileSiteKey: null });

    const set = await app.request("/config", {}, makeEnv({ TURNSTILE_SITE_KEY: "0xsite", TURNSTILE_SECRET_KEY: "0xsecret" }));
    expect(await set.json()).toEqual({ turnstileSiteKey: "0xsite" });
  });

  it("subscribes a valid email to the configured Resend segment", async () => {
    const calls: { url: string; method?: string; body?: unknown }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), method: init?.method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify({ id: "c_1" }), { status: 201 });
    };

    const res = await createSubscribeRoutes(mockFetch).request(
      "/",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "  Alice@Example.com ", source: "footer" }) },
      makeEnv(),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(calls).toEqual([
      {
        url: "https://api.resend.com/contacts",
        method: "POST",
        body: { email: "alice@example.com", unsubscribed: false, segments: [{ id: "seg_abc" }] },
      },
    ]);
  });

  it("re-subscribes and attaches segment if Resend responds 409 for an existing contact", async () => {
    const calls: { url: string; method?: string }[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      calls.push({ url, method: init?.method });
      if (url.endsWith("/contacts") && init?.method === "POST") {
        return new Response(JSON.stringify({ message: "Contact already exists" }), { status: 409 });
      }
      return new Response(JSON.stringify({ id: "c_1" }), { status: 200 });
    };

    const res = await createSubscribeRoutes(mockFetch).request(
      "/",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "bob@example.com" }) },
      makeEnv(),
    );
    expect(res.status).toBe(200);
    expect(calls).toEqual([
      { url: "https://api.resend.com/contacts", method: "POST" },
      { url: "https://api.resend.com/contacts/bob%40example.com", method: "PATCH" },
      { url: "https://api.resend.com/contacts/bob%40example.com/segments/seg_abc", method: "POST" },
    ]);
  });

  it("silently ignores honeypot bots and rejects invalid emails", async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };
    const app = createSubscribeRoutes(mockFetch);

    const bot = await app.request(
      "/",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "bot@example.com", website: "http://spam.tld" }) },
      makeEnv(),
    );
    expect(bot.status).toBe(200);
    expect(called).toBe(false);

    const bad = await app.request(
      "/",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "not-an-email" }) },
      makeEnv(),
    );
    expect(bad.status).toBe(400);
  });

  it("enforces Cloudflare Turnstile verification when TURNSTILE_SECRET_KEY is configured", async () => {
    const calls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("turnstile")) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: "c_1" }), { status: 201 });
    };
    const app = createSubscribeRoutes(mockFetch);
    const env = makeEnv({ TURNSTILE_SECRET_KEY: "0xsecret" });

    const missing = await app.request(
      "/",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "sam@example.com" }) },
      env,
    );
    expect(missing.status).toBe(400);
    expect(calls).toHaveLength(0);

    const ok = await app.request(
      "/",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "sam@example.com", turnstileToken: "tok_123" }) },
      env,
    );
    expect(ok.status).toBe(200);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("turnstile");
  });

  it("succeeds locally when RESEND_API_KEY or RESEND_SEGMENT_ID is blank", async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response("{}", { status: 200 });
    };
    const res = await createSubscribeRoutes(mockFetch).request(
      "/",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "local@example.com" }) },
      makeEnv({ RESEND_API_KEY: "", RESEND_SEGMENT_ID: "" }),
    );
    expect(res.status).toBe(200);
    expect(called).toBe(false);
  });
});
