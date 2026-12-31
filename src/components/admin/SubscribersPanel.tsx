"use client";

import { useMemo, useState } from "react";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { formatDate } from "@/lib/dates";
import { adminSubscriberInputSchema, type ResendSubscriber } from "@shared/newsletter";
import { Banner, Field, Modal, TextInput } from "./form";

export interface SubscribersResponse {
  configured: boolean;
  subscribers: ResendSubscriber[];
  activeCount: number;
  unsubscribedCount: number;
  totalCount: number;
  truncated: boolean;
}

interface Props {
  data: SubscribersResponse | null;
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onChanged: (next: SubscribersResponse) => void;
}

export function SubscribersPanel({ data, loading, error, onRefresh, onChanged }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "unsubscribed">("all");
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.subscribers.filter((s) => {
      if (filter === "active" && s.unsubscribed) return false;
      if (filter === "unsubscribed" && !s.unsubscribed) return false;
      if (q && !s.email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, filter, query]);

  if (loading && !data) return <p className="muted" role="status">Loading subscribers…</p>;
  if (error && !data) {
    return (
      <Banner>
        <span>{error}</span>
        <button type="button" className="btn btn--outline btn--sm" onClick={onRefresh}>
          Try again
        </button>
      </Banner>
    );
  }
  if (!data || !data.configured) {
    return (
      <div className="admin-card admin-empty">
        <p>Resend subscriber list isn’t connected yet.</p>
        <p className="muted">
          Create a Segment in Resend and set <code>RESEND_API_KEY</code> and <code>RESEND_SEGMENT_ID</code> to manage subscribers here.
        </p>
      </div>
    );
  }

  async function toggleStatus(sub: ResendSubscriber) {
    setBusyId(sub.id);
    setActionError("");
    try {
      const action = sub.unsubscribed ? "resubscribe" : "unsubscribe";
      const next = await adminFetch<SubscribersResponse>(`/emails/subscribers/${encodeURIComponent(sub.id)}/${action}`, {
        method: "POST",
      });
      onChanged(next);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not update subscriber.");
    } finally {
      setBusyId(null);
    }
  }

  async function removeContact(id: string) {
    setBusyId(id);
    setActionError("");
    try {
      const next = await adminFetch<SubscribersResponse>(`/emails/subscribers/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      onChanged(next);
      setConfirmRemoveId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not remove subscriber.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      {actionError && <Banner>{actionError}</Banner>}
      {data.truncated && (
        <Banner tone="info">Showing the first {data.totalCount} contacts in this segment. Manage larger exports directly in Resend.</Banner>
      )}

      <div className="admin-email-stats">
        <div className="admin-card">
          <div className="muted" style={{ fontSize: "0.85rem" }}>Active subscribers</div>
          <div className="admin-email-stat__value">{data.activeCount}</div>
        </div>
        <div className="admin-card">
          <div className="muted" style={{ fontSize: "0.85rem" }}>Unsubscribed</div>
          <div className="admin-email-stat__value">{data.unsubscribedCount}</div>
        </div>
        <div className="admin-card">
          <div className="muted" style={{ fontSize: "0.85rem" }}>Resend free-tier usage</div>
          <div className="admin-email-stat__value">
            {data.totalCount} <span className="muted" style={{ fontSize: "0.95rem", fontWeight: 400 }}>/ 1,000</span>
          </div>
        </div>
      </div>

      <div className="admin-email-toolbar">
        <div className="admin-tabs" style={{ marginBottom: 0 }}>
          {(["all", "active", "unsubscribed"] as const).map((tab) => (
            <button key={tab} type="button" className="admin-tab" aria-pressed={filter === tab} onClick={() => setFilter(tab)}>
              {tab === "all" ? `All (${data.totalCount})` : tab === "active" ? `Subscribed (${data.activeCount})` : `Unsubscribed (${data.unsubscribedCount})`}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input
            type="search"
            className="admin-input"
            style={{ width: 220 }}
            placeholder="Filter by email…"
            aria-label="Filter subscribers by email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="btn btn--outline btn--sm" disabled={loading} onClick={onRefresh}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <button type="button" className="btn btn--sm" onClick={() => setAdding(true)}>
            Add subscriber
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="admin-card admin-empty">
          <p>{data.totalCount === 0 ? "No subscribers yet." : "No matching subscribers."}</p>
        </div>
      ) : (
        <div className="admin-card admin-tablewrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Status</th>
                <th>Joined</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td style={{ overflowWrap: "anywhere" }}>{s.email}</td>
                  <td>
                    <span className={s.unsubscribed ? "admin-badge admin-badge--muted" : "admin-badge admin-badge--ok"}>
                      {s.unsubscribed ? "Unsubscribed" : "Subscribed"}
                    </span>
                  </td>
                  <td className="muted">{formatDate(s.createdAt) || "—"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {confirmRemoveId === s.id ? (
                      <span style={{ display: "inline-flex", gap: 6 }}>
                        <button type="button" className="btn btn--danger btn--sm" disabled={busyId === s.id} onClick={() => void removeContact(s.id)}>
                          Confirm delete
                        </button>
                        <button type="button" className="btn btn--outline btn--sm" disabled={busyId === s.id} onClick={() => setConfirmRemoveId(null)}>
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <span style={{ display: "inline-flex", gap: 6 }}>
                        <button type="button" className="btn btn--outline btn--sm" disabled={busyId === s.id} onClick={() => void toggleStatus(s)}>
                          {s.unsubscribed ? "Re-subscribe" : "Unsubscribe"}
                        </button>
                        <button type="button" className="btn btn--danger-outline btn--sm" disabled={busyId === s.id} onClick={() => setConfirmRemoveId(s.id)}>
                          Delete
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding && (
        <AddSubscriberModal
          onClose={() => setAdding(false)}
          onAdded={(next) => {
            onChanged(next);
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function AddSubscriberModal({ onClose, onAdded }: { onClose: () => void; onAdded: (next: SubscribersResponse) => void }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = adminSubscriberInputSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const next = await adminFetch<SubscribersResponse>("/emails/subscribers", {
        method: "POST",
        body: { subscriber: parsed.data },
      });
      onAdded(next);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Could not add subscriber.");
      setSaving(false);
    }
  }

  return (
    <Modal title="Add subscriber" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Email address" error={error} hint="Make sure you have this person’s permission to receive email updates.">
          <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" required maxLength={200} />
        </Field>
        <div className="admin-modal__actions">
          <button type="button" className="btn btn--outline btn--sm" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--sm" disabled={saving}>
            {saving ? "Adding…" : "Add subscriber"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
