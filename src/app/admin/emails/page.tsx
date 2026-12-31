"use client";

import { useCallback, useEffect, useState } from "react";
import { EmailComposer, STATUS_BADGE } from "@/components/admin/EmailComposer";
import { SubscribersPanel, type SubscribersResponse } from "@/components/admin/SubscribersPanel";
import { Banner } from "@/components/admin/form";
import { adminFetch } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/dates";
import { useAdminResource } from "@/lib/use-admin-resource";
import type { EmailDraftRecord, EmailImageOption, EmailProductCard } from "@shared/newsletter";

interface EmailsResponse {
  configured: boolean;
  from: string;
  replyTo: string;
  site: { name: string; url: string; contactEmail: string };
  drafts: EmailDraftRecord[];
  products: EmailProductCard[];
  siteImages: EmailImageOption[];
}

export default function AdminEmailsPage() {
  const { state, reload } = useAdminResource<EmailsResponse>("/emails");
  const [draftsOverride, setDraftsOverride] = useState<EmailDraftRecord[] | null>(null);
  const [tab, setTab] = useState<"broadcasts" | "subscribers">("broadcasts");
  const [editing, setEditing] = useState<{ sessionKey: number; draft: EmailDraftRecord | null } | null>(null);
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const [subsData, setSubsData] = useState<SubscribersResponse | null>(null);
  const [subsLoading, setSubsLoading] = useState(false);
  const [subsError, setSubsError] = useState("");

  const loadSubscribers = useCallback(() => {
    setSubsLoading(true);
    setSubsError("");
    adminFetch<SubscribersResponse>("/emails/subscribers").then(
      (res) => {
        setSubsData(res);
        setSubsLoading(false);
      },
      (err: Error) => {
        setSubsError(err.message);
        setSubsLoading(false);
      },
    );
  }, []);

  useEffect(() => {
    loadSubscribers();
  }, [loadSubscribers]);

  if (state.status === "loading") return <p className="muted" role="status">Loading…</p>;
  if (state.status === "error") return <Banner>{state.message}</Banner>;

  const data = state.data;
  const drafts = draftsOverride ?? data.drafts;
  const activeSubscriberCount = subsData?.configured ? subsData.activeCount : null;

  if (editing) {
    return (
      <EmailComposer
        key={editing.sessionKey}
        initial={editing.draft}
        configured={data.configured}
        from={data.from}
        replyTo={data.replyTo}
        site={data.site}
        products={data.products}
        siteImages={data.siteImages}
        activeSubscriberCount={activeSubscriberCount}
        onBack={() => {
          setEditing(null);
          reload();
        }}
        onSaved={(saved, all) => {
          setDraftsOverride(all);
          setEditing((prev) => (prev ? { ...prev, draft: saved } : { sessionKey: Date.now(), draft: saved }));
        }}
        onDeleted={(all) => {
          setDraftsOverride(all);
          setEditing(null);
        }}
      />
    );
  }

  const scheduled = drafts.filter((d) => d.status === "scheduled" || d.status === "queued");
  const draftList = drafts.filter((d) => d.status === "draft");
  const history = drafts.filter((d) => d.status === "sent" || d.status === "canceled");

  async function duplicate(id: number) {
    setBusyId(id);
    setActionError("");
    try {
      const res = await adminFetch<{ draft: EmailDraftRecord; drafts: EmailDraftRecord[] }>(`/emails/drafts/${id}/duplicate`, {
        method: "POST",
      });
      setDraftsOverride(res.drafts);
      setEditing({ sessionKey: Date.now(), draft: res.draft });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not duplicate email.");
    } finally {
      setBusyId(null);
    }
  }

  async function cancelSchedule(id: number) {
    setBusyId(id);
    setActionError("");
    try {
      const res = await adminFetch<{ draft: EmailDraftRecord; drafts: EmailDraftRecord[] }>(`/emails/drafts/${id}/cancel`, {
        method: "POST",
      });
      setDraftsOverride(res.drafts);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not cancel schedule.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>Emails</h1>
          <p className="muted">Compose, schedule and send updates to your subscribers via Resend.</p>
        </div>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setTab("broadcasts");
            setEditing({ sessionKey: Date.now(), draft: null });
          }}
        >
          New email
        </button>
      </div>

      <div className="admin-tabs">
        <button type="button" className="admin-tab" aria-pressed={tab === "broadcasts"} onClick={() => setTab("broadcasts")}>
          Broadcasts ({drafts.length})
        </button>
        <button type="button" className="admin-tab" aria-pressed={tab === "subscribers"} onClick={() => setTab("subscribers")}>
          Subscribers{activeSubscriberCount !== null ? ` (${activeSubscriberCount})` : ""}
        </button>
      </div>

      {tab === "subscribers" ? (
        <SubscribersPanel
          data={subsData}
          loading={subsLoading}
          error={subsError}
          onRefresh={loadSubscribers}
          onChanged={setSubsData}
        />
      ) : (
        <>
          {!data.configured && (
            <Banner tone="info">
              Resend marketing isn’t configured yet (set <code>RESEND_API_KEY</code> and <code>RESEND_SEGMENT_ID</code>). Drafts and local previews still work.
            </Banner>
          )}
          {actionError && <Banner>{actionError}</Banner>}

          {drafts.length === 0 && (
            <div className="admin-card admin-empty">
              <p>No emails yet.</p>
              <p className="muted">Create your first announcement to preview, test-send, and schedule it for your list.</p>
            </div>
          )}

          {scheduled.length > 0 && (
            <>
              <h2 className="admin-subhead">Scheduled &amp; sending</h2>
              <div className="admin-links">
                {scheduled.map((d) => (
                  <DraftCard
                    key={d.id}
                    draft={d}
                    busy={busyId === d.id}
                    onOpen={() => setEditing({ sessionKey: Date.now(), draft: d })}
                    onDuplicate={() => void duplicate(d.id)}
                    onCancel={() => void cancelSchedule(d.id)}
                  />
                ))}
              </div>
            </>
          )}

          {draftList.length > 0 && (
            <>
              <h2 className="admin-subhead">Drafts</h2>
              <div className="admin-links">
                {draftList.map((d) => (
                  <DraftCard
                    key={d.id}
                    draft={d}
                    busy={busyId === d.id}
                    onOpen={() => setEditing({ sessionKey: Date.now(), draft: d })}
                    onDuplicate={() => void duplicate(d.id)}
                  />
                ))}
              </div>
            </>
          )}

          {history.length > 0 && (
            <>
              <h2 className="admin-subhead">Sent &amp; past</h2>
              <div className="admin-links">
                {history.map((d) => (
                  <DraftCard
                    key={d.id}
                    draft={d}
                    busy={busyId === d.id}
                    onOpen={() => setEditing({ sessionKey: Date.now(), draft: d })}
                    onDuplicate={() => void duplicate(d.id)}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}

function DraftCard({
  draft,
  busy,
  onOpen,
  onDuplicate,
  onCancel,
}: {
  draft: EmailDraftRecord;
  busy: boolean;
  onOpen: () => void;
  onDuplicate: () => void;
  onCancel?: () => void;
}) {
  const badge = STATUS_BADGE[draft.status];
  const meta =
    draft.status === "scheduled" && draft.scheduledAt
      ? `Scheduled for ${formatDateTime(draft.scheduledAt)}`
      : draft.status === "sent" && draft.sentAt
        ? `Sent ${formatDateTime(draft.sentAt)}`
        : `Updated ${formatDateTime(draft.updatedAt)}`;

  return (
    <div className="admin-card admin-link">
      <div className="admin-link__head">
        <strong>{draft.subject || <span className="muted">(Untitled draft)</span>}</strong>
        <span className={badge.className}>{badge.label}</span>
      </div>
      {draft.previewText && <p className="muted admin-link__meta">{draft.previewText}</p>}
      <p className="muted admin-link__meta">
        {meta}
        {draft.productSlugs.length > 0 ? ` · ${draft.productSlugs.length} featured ${draft.productSlugs.length === 1 ? "product" : "products"}` : ""}
      </p>
      <div className="admin-modal__actions" style={{ justifyContent: "flex-start", marginTop: 0 }}>
        <button type="button" className="btn btn--sm" disabled={busy} onClick={onOpen}>
          {draft.status === "draft" ? "Edit" : "View"}
        </button>
        {onCancel && (
          <button type="button" className="btn btn--danger-outline btn--sm" disabled={busy} onClick={onCancel}>
            {busy ? "Canceling…" : "Cancel schedule"}
          </button>
        )}
        <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={onDuplicate}>
          Duplicate
        </button>
      </div>
    </div>
  );
}
