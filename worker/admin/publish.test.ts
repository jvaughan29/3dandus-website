import { describe, expect, it } from "vitest";
import { summarise, type WorkflowRun } from "./publish";

const T0 = Date.parse("2026-12-20T10:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
const run = (over: Partial<WorkflowRun> = {}): WorkflowRun => ({ status: "completed", conclusion: "success", createdAt: iso(T0 + 2_000), url: "https://example.com/run", ...over });
const state = (over = {}) => ({ changed_at: iso(T0 - 60_000), published_at: iso(T0 - 60_000), requested_at: null, ...over });

describe("summarise", () => {
  it("has pending changes when edits are newer than the last publish", () => {
    expect(summarise(state(), null, T0).pending).toBe(false);
    expect(summarise(state({ changed_at: iso(T0) }), null, T0).pending).toBe(true);
    expect(summarise(state({ published_at: null }), null, T0).pending).toBe(true);
  });

  it("is idle when nothing was requested or the request is long past", () => {
    expect(summarise(state(), null, T0).phase).toBe("idle");
    expect(summarise(state({ requested_at: iso(T0 - 3_600_000) }), run({ conclusion: "failure" }), T0).phase).toBe("idle");
  });

  it("is running while the run is queued, in progress, or not yet visible", () => {
    const requested = state({ requested_at: iso(T0) });
    expect(summarise(requested, null, T0 + 10_000).phase).toBe("running");
    expect(summarise(requested, run({ status: "queued", conclusion: null }), T0 + 10_000).phase).toBe("running");
    expect(summarise(requested, run({ status: "in_progress", conclusion: null }), T0 + 60_000).phase).toBe("running");
  });

  it("ignores runs from before the request", () => {
    const requested = state({ requested_at: iso(T0) });
    expect(summarise(requested, run({ createdAt: iso(T0 - 600_000) }), T0 + 10_000).phase).toBe("running");
  });

  it("fails when GitHub never starts the run", () => {
    expect(summarise(state({ requested_at: iso(T0) }), null, T0 + 120_000).phase).toBe("failed");
  });

  it("reports the outcome of a finished run", () => {
    const requested = state({ requested_at: iso(T0) });
    expect(summarise(requested, run(), T0 + 200_000).phase).toBe("idle");
    expect(summarise(requested, run({ conclusion: "failure" }), T0 + 200_000)).toMatchObject({ phase: "failed", runUrl: "https://example.com/run" });
    expect(summarise(requested, run({ conclusion: "cancelled" }), T0 + 200_000).phase).toBe("failed");
  });
});
