"use client";

import { useEffect, useId, useRef, useState } from "react";

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: "light" | "dark" | "auto";
      appearance?: "always" | "execute" | "interaction-only";
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let configPromise: Promise<string | null> | null = null;
function fetchTurnstileSiteKey(): Promise<string | null> {
  if (!configPromise) {
    configPromise = fetch("/api/subscribe/config")
      .then((res) => (res.ok ? (res.json() as Promise<{ turnstileSiteKey?: string | null }>) : null))
      .then((data) => data?.turnstileSiteKey || null)
      .catch(() => null);
  }
  return configPromise;
}

let scriptPromise: Promise<TurnstileApi | null> | null = null;
function loadTurnstileScript(): Promise<TurnstileApi | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-turnstile="1"]');
      if (existing) {
        existing.addEventListener("load", () => resolve(window.turnstile ?? null), { once: true });
        existing.addEventListener("error", () => resolve(null), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = "1";
      script.onload = () => resolve(window.turnstile ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

interface Props {
  source: "footer" | "paused";
  variant?: "band" | "compact";
  heading?: string;
  intro?: string;
  buttonLabel?: string;
}

export function SubscribeForm({ source, variant = "band", heading, intro, buttonLabel = "Join" }: Props) {
  const inputId = useId();
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "submitting" | "done">("idle");
  const [error, setError] = useState("");

  const turnstileRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const tokenRef = useRef<string>("");
  const [siteKey, setSiteKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchTurnstileSiteKey().then((key) => {
      if (active && key) setSiteKey(key);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!siteKey || state === "done") return;
    let cancelled = false;
    void loadTurnstileScript().then((api) => {
      if (cancelled || !api || !turnstileRef.current) return;
      if (widgetIdRef.current) {
        api.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      widgetIdRef.current = api.render(turnstileRef.current, {
        sitekey: siteKey,
        theme: "light",
        appearance: "interaction-only",
        callback: (token) => {
          tokenRef.current = token;
        },
        "expired-callback": () => {
          tokenRef.current = "";
        },
        "error-callback": () => {
          tokenRef.current = "";
        },
      });
    });
    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, state]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (siteKey && !tokenRef.current) {
      setError("Verification is still loading — please try again in a moment (or disable any blocker on this page).");
      return;
    }
    setState("submitting");
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          source,
          website,
          ...(tokenRef.current ? { turnstileToken: tokenRef.current } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Could not subscribe right now.");
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not subscribe right now.");
      setState("idle");
      tokenRef.current = "";
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.reset(widgetIdRef.current);
      }
    }
  }

  if (state === "done") {
    return (
      <div className={`subscribe subscribe--${variant}`} role="status">
        {heading && <h2 className="subscribe__heading">{heading}</h2>}
        <p className="subscribe__done">
          {source === "paused"
            ? "Thanks — you’re on the list! We’ll email you when orders reopen and when new pieces drop."
            : "Thanks — you’re on the list! We’ll email you when new pieces drop."}
        </p>
      </div>
    );
  }

  return (
    <div className={`subscribe subscribe--${variant}`}>
      {heading && <h2 className="subscribe__heading">{heading}</h2>}
      {intro && <p className="subscribe__intro muted">{intro}</p>}
      <form className="subscribe__form" onSubmit={onSubmit}>
        <label htmlFor={inputId} className="visually-hidden">
          Email address
        </label>
        <div className="subscribe__row">
          <input
            id={inputId}
            className="subscribe__input"
            type="email"
            name="email"
            required
            maxLength={200}
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={state === "submitting"}
          />
          <button className={`btn${variant === "compact" ? " btn--sm" : ""}`} type="submit" disabled={state === "submitting"}>
            {state === "submitting" ? "Joining…" : buttonLabel}
          </button>
        </div>
        <input
          name="website"
          className="hp"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
        {siteKey && <div ref={turnstileRef} className="subscribe__turnstile" />}
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </div>
  );
}
