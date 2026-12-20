"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_WRITE_EVENT, AdminApiError, adminFetch } from "@/lib/admin-api";
import type { PublishStatus } from "@shared/publish";
import { Banner, Modal } from "./form";

const POLL_IDLE_MS = 30_000;
const POLL_RUNNING_MS = 5_000;

function usePublishStatus() {
  const [status, setStatus] = useState<PublishStatus | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  const refresh = useCallback(() => {
    adminFetch<PublishStatus>("/publish").then(
      (s) => {
        setStatus(s);
        setUnavailable(false);
      },
      () => setUnavailable(true),
    );
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(ADMIN_WRITE_EVENT, refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(ADMIN_WRITE_EVENT, refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  const running = status?.phase === "running";
  useEffect(() => {
    const timer = setInterval(refresh, running ? POLL_RUNNING_MS : POLL_IDLE_MS);
    return () => clearInterval(timer);
  }, [refresh, running]);

  return { status, unavailable, setStatus };
}

export function PublishBar() {
  const { status, unavailable, setStatus } = usePublishStatus();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!status) return unavailable ? <span className="admin-publish__text">Publish status unavailable</span> : null;
  if (!status.configured) return <span className="admin-publish__text">Publishing isn’t set up</span>;

  const running = status.phase === "running";
  const [tone, text] = running
    ? ["busy", "Publishing… about two minutes"]
    : status.phase === "failed"
      ? ["bad", "Publish failed"]
      : status.pending
        ? ["pending", "Unpublished changes"]
        : ["ok", "Website is up to date"];

  async function publish() {
    setBusy(true);
    setError("");
    try {
      setStatus(await adminFetch<PublishStatus>("/publish", { method: "POST" }));
      setConfirming(false);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-publish">
      <span className="admin-publish__text" data-tone={tone} role="status">
        <span className="admin-publish__dot" aria-hidden="true" />
        <span className="admin-publish__label">{text}</span>
        {status.phase === "failed" && status.runUrl && (
          <a href={status.runUrl} target="_blank" rel="noreferrer" className="admin-top__link">
            View log
          </a>
        )}
      </span>
      <button
        type="button"
        className="admin-publish__btn"
        disabled={running}
        onClick={() => {
          setError("");
          setConfirming(true);
        }}
      >
        {status.phase === "failed" ? "Try again" : "Publish"}
      </button>

      {confirming && (
        <Modal title="Publish the website?" onClose={() => setConfirming(false)}>
          {error && <Banner>{error}</Banner>}
          <p>
            Everything you’ve saved goes live in about two minutes. Customers can keep browsing and ordering while it happens.
            {!status.pending && " There are no unpublished changes right now."}
          </p>
          <div className="admin-modal__actions">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn btn--sm" onClick={publish} disabled={busy}>
              {busy ? "Starting…" : "Publish now"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
