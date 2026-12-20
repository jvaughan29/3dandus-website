import type { PublishStatus } from "../../shared/publish";
import { NOW_SQL } from "./db";
import { newAdminApp, type AdminApp } from "./types";

const WORKFLOW = "publish.yml";
const REF = "main";
/** Runs are only looked up for this long after a publish is requested. */
const WATCH_MS = 20 * 60_000;
/** A dispatched run should appear on GitHub within this long. */
const START_GRACE_MS = 90_000;
/** Allowance for clock differences between this Worker and GitHub. */
const SKEW_MS = 15_000;

export interface WorkflowRun {
  status: string;
  conclusion: string | null;
  createdAt: string;
  url: string;
}

export interface PublishState {
  changed_at: string | null;
  published_at: string | null;
  requested_at: string | null;
}

export function summarise(state: PublishState, run: WorkflowRun | null, now: number): Omit<PublishStatus, "configured" | "checkFailed"> {
  const pending = state.changed_at !== null && (state.published_at === null || state.changed_at > state.published_at);
  const base = { pending, changedAt: state.changed_at, publishedAt: state.published_at, runUrl: null as string | null };

  const requested = state.requested_at ? Date.parse(state.requested_at) : NaN;
  if (Number.isNaN(requested) || now - requested > WATCH_MS) return { ...base, phase: "idle" };

  const ours = run && Date.parse(run.createdAt) >= requested - SKEW_MS ? run : null;
  if (!ours) return { ...base, phase: now - requested > START_GRACE_MS ? "failed" : "running" };

  const runUrl = ours.url;
  if (ours.status !== "completed") return { ...base, runUrl, phase: "running" };
  return { ...base, runUrl, phase: ours.conclusion === "success" ? "idle" : "failed" };
}

export function createPublishRoutes(fetcher: typeof fetch = fetch): AdminApp {
  const routes = newAdminApp();

  const github = (env: { PUBLISH_GITHUB_TOKEN?: string; PUBLISH_REPO?: string }, path: string, init: RequestInit = {}) =>
    fetcher(`https://api.github.com/repos/${env.PUBLISH_REPO}/actions/workflows/${WORKFLOW}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${env.PUBLISH_GITHUB_TOKEN}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        "user-agent": "admin-publish",
        ...(init.body ? { "content-type": "application/json" } : {}),
      },
    });

  async function status(env: Parameters<typeof github>[0] & { DB: D1Database }, now: number): Promise<PublishStatus> {
    const state = (await env.DB.prepare("SELECT changed_at, published_at, requested_at FROM publish_state WHERE id = 1").first<PublishState>()) ?? {
      changed_at: null,
      published_at: null,
      requested_at: null,
    };
    const configured = Boolean(env.PUBLISH_GITHUB_TOKEN && env.PUBLISH_REPO);
    const watching = state.requested_at !== null && now - Date.parse(state.requested_at) <= WATCH_MS;

    let run: WorkflowRun | null = null;
    let checkFailed = false;
    if (configured && watching) {
      try {
        const res = await github(env, "/runs?event=workflow_dispatch&per_page=1");
        if (!res.ok) throw new Error(String(res.status));
        const latest = ((await res.json()) as { workflow_runs?: { status: string; conclusion: string | null; created_at: string; html_url: string }[] }).workflow_runs?.[0];
        run = latest ? { status: latest.status, conclusion: latest.conclusion, createdAt: latest.created_at, url: latest.html_url } : null;
      } catch {
        checkFailed = true;
      }
    }
    const summary = checkFailed ? { ...summarise({ ...state, requested_at: null }, null, now) } : summarise(state, run, now);
    return { configured, ...summary, ...(checkFailed ? { checkFailed } : {}) };
  }

  routes.get("/", async (c) => c.json(await status(c.env, Date.now())));

  routes.post("/", async (c) => {
    if (!c.env.PUBLISH_GITHUB_TOKEN || !c.env.PUBLISH_REPO) return c.json({ error: "Publishing isn't set up yet." }, 503);

    const requestedAt = new Date().toISOString();
    if ((await status(c.env, Date.now())).phase === "running") return c.json({ error: "A publish is already in progress." }, 409);

    let res: Response;
    try {
      res = await github(c.env, "/dispatches", { method: "POST", body: JSON.stringify({ ref: REF }) });
    } catch {
      return c.json({ error: "Couldn't reach GitHub. Try again in a moment." }, 502);
    }
    if (res.status !== 204) {
      console.error("Publish dispatch failed", res.status, await res.text().catch(() => ""));
      return c.json({ error: "GitHub didn't start the publish. The access token may have expired." }, 502);
    }

    await c.env.DB.prepare("UPDATE publish_state SET requested_at = ? WHERE id = 1").bind(requestedAt).run();
    return c.json(await status(c.env, Date.now()), 202);
  });

  return routes;
}

export const bumpChanged = async (db: D1Database) => {
  await db.prepare(`UPDATE publish_state SET changed_at = ${NOW_SQL} WHERE id = 1`).run();
};
