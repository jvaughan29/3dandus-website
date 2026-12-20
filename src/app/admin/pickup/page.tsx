"use client";

import { useState } from "react";
import { Banner, Field, FormProvider, Modal, Select, TextArea, TextField } from "@/components/admin/form";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/dates";
import { useDraft } from "@/lib/form-state";
import { useAdminResource } from "@/lib/use-admin-resource";
import { fieldErrors } from "@shared/form";
import { PICKUP_EXPIRY_DAYS, pickupLinkInputSchema, pickupPath, type AdminPickupLink, type PickupStatus } from "@shared/pickup";

type Response = { links: AdminPickupLink[]; created?: AdminPickupLink };

const BADGE: Record<PickupStatus, { label: string; className: string }> = {
  active: { label: "Active", className: "admin-badge admin-badge--ok" },
  used: { label: "Used", className: "admin-badge" },
  expired: { label: "Expired", className: "admin-badge admin-badge--muted" },
  revoked: { label: "Revoked", className: "admin-badge admin-badge--muted" },
};

const linkUrl = (token: string) => `${location.origin}${pickupPath(token)}`;

export default function PickupLinksPage() {
  const { state } = useAdminResource<Response>("/pickup-links");
  const [override, setOverride] = useState<AdminPickupLink[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<AdminPickupLink | null>(null);

  if (state.status === "loading") return <p className="muted" role="status">Loading…</p>;
  if (state.status === "error") return <Banner>{state.message}</Banner>;
  const links = override ?? state.data.links;
  const active = links.filter((l) => l.status === "active");
  const past = links.filter((l) => l.status !== "active");

  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>Pickup links</h1>
          <p className="muted">Send one to a customer so they can collect an order instead of having it shipped. Pickup isn't offered without a link.</p>
        </div>
        <button type="button" className="btn" onClick={() => setCreating(true)}>
          New link
        </button>
      </div>

      {links.length === 0 && (
        <div className="admin-card admin-empty">
          <p>No pickup links yet.</p>
        </div>
      )}

      {active.length > 0 && (
        <>
          <h2 className="admin-subhead">Active</h2>
          <div className="admin-links">
            {active.map((l) => (
              <LinkCard key={l.id} link={l} onChanged={setOverride} />
            ))}
          </div>
        </>
      )}

      {past.length > 0 && (
        <>
          <h2 className="admin-subhead">Past</h2>
          <div className="admin-links">
            {past.map((l) => (
              <LinkCard key={l.id} link={l} onChanged={setOverride} />
            ))}
          </div>
        </>
      )}

      {creating && (
        <CreateDialog
          onClose={() => setCreating(false)}
          onCreated={(res) => {
            setOverride(res.links);
            setCreated(res.created ?? null);
            setCreating(false);
          }}
        />
      )}
      {created && (
        <Modal title="Link ready" onClose={() => setCreated(null)}>
          <p>Send this to {created.label}. Anyone with the link can place a pickup order until it expires or you revoke it.</p>
          <CopyField url={linkUrl(created.token)} />
          <div className="admin-modal__actions">
            <button type="button" className="btn btn--sm" onClick={() => setCreated(null)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function CopyField({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }
  return (
    <div className="admin-linkcopy">
      <input className="admin-input" readOnly value={url} aria-label="Pickup link" onFocus={(e) => e.target.select()} />
      <button type="button" className="btn btn--outline btn--sm" onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function LinkCard({ link, onChanged }: { link: AdminPickupLink; onChanged: (links: AdminPickupLink[]) => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const badge = BADGE[link.status];

  async function revoke() {
    setBusy(true);
    setError("");
    try {
      onChanged((await adminFetch<Response>(`/pickup-links/${link.id}/revoke`, { method: "POST" })).links);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  const when =
    link.status === "used"
      ? `Used ${formatDateTime(link.usedAt)}`
      : link.status === "revoked"
        ? `Revoked ${formatDateTime(link.revokedAt)}`
        : `${link.status === "expired" ? "Expired" : "Expires"} ${formatDateTime(link.expiresAt)}`;

  return (
    <div className="admin-card admin-link">
      <div className="admin-link__head">
        <strong>{link.label}</strong>
        <span className={badge.className}>{badge.label}</span>
      </div>
      <p className="muted admin-link__meta">
        {when} · Created {formatDateTime(link.createdAt)}
      </p>
      <address className="admin-address muted">{link.address}</address>
      {error && <Banner>{error}</Banner>}
      {link.status === "active" && (
        <>
          <CopyField url={linkUrl(link.token)} />
          <div className="admin-modal__actions" style={{ justifyContent: "flex-start", marginTop: 0 }}>
            {confirming ? (
              <>
                <button type="button" className="btn btn--danger btn--sm" disabled={busy} onClick={revoke}>
                  Yes, revoke link
                </button>
                <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" className="btn btn--danger-outline btn--sm" onClick={() => setConfirming(true)}>
                Revoke
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function CreateDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (res: Response) => void }) {
  const { draft, set } = useDraft({ label: "", address: "", expiresInDays: 7 });
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const checked = pickupLinkInputSchema.safeParse(draft);
  const errors = { ...(attempted && !checked.success ? fieldErrors(checked.error) : {}), ...serverErrors };

  async function create() {
    setAttempted(true);
    setServerErrors({});
    setMessage("");
    if (!checked.success) return;
    setSaving(true);
    try {
      onCreated(await adminFetch<Response>("/pickup-links", { method: "POST", body: { link: checked.data } }));
    } catch (err) {
      if (!(err instanceof AdminApiError)) throw err;
      setServerErrors(err.fields);
      setMessage(err.message);
      setSaving(false);
    }
  }

  return (
    <Modal title="New pickup link" onClose={onClose}>
      {message && <Banner>{message}</Banner>}
      <FormProvider value={{ draft, set, errors }}>
        <TextField path="label" label="Who is it for?" hint="Only you see this." maxLength={80} />
        <Field label="Pickup address and instructions" error={errors.address} hint="Shown to the customer in their confirmation email after they pay. Never shown on the site.">
          <TextArea rows={4} invalid={!!errors.address} value={draft.address} onChange={(e) => set("address", e.target.value)} maxLength={500} />
        </Field>
        <Field label="Link expires" error={errors.expiresInDays}>
          <Select value={draft.expiresInDays} onChange={(e) => set("expiresInDays", Number(e.target.value))}>
            {PICKUP_EXPIRY_DAYS.map((d) => (
              <option key={d} value={d}>
                {d === 1 ? "After 1 day" : `After ${d} days`}
              </option>
            ))}
          </Select>
        </Field>
      </FormProvider>
      <div className="admin-modal__actions">
        <button type="button" className="btn btn--outline btn--sm" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--sm" disabled={saving} onClick={create}>
          {saving ? "Creating…" : "Create link"}
        </button>
      </div>
    </Modal>
  );
}
