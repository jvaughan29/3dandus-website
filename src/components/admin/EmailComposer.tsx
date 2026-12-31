"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { formatDateTime } from "@/lib/dates";
import { mediaUrl } from "@/lib/images";
import { fieldErrors } from "@shared/form";
import {
  MAX_FEATURED_PRODUCTS,
  MAX_SCHEDULE_DAYS,
  emailDraftReadySchema,
  renderBroadcastEmail,
  validateScheduledAt,
  type EmailDraftInput,
  type EmailDraftRecord,
  type EmailDraftStatus,
  type EmailImageOption,
  type EmailInstagramCard,
  type EmailProductCard,
} from "@shared/newsletter";
import { formatPrice } from "@shared/pricing";
import { useAdminSession } from "./AdminShell";
import { ImageCropDialog } from "./ImageCropDialog";
import { Banner, Card, Field, Modal, Select, TextArea, TextInput, useUnsavedWarning } from "./form";

export const STATUS_BADGE: Record<EmailDraftStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "admin-badge" },
  scheduled: { label: "Scheduled", className: "admin-badge admin-badge--warn" },
  queued: { label: "Sending", className: "admin-badge admin-badge--warn" },
  sent: { label: "Sent", className: "admin-badge admin-badge--ok" },
  canceled: { label: "Canceled", className: "admin-badge admin-badge--muted" },
};

const EMPTY_INPUT: EmailDraftInput = {
  subject: "",
  previewText: "",
  heroImageKey: null,
  bodyMarkdown: "",
  productSlugs: [],
  instagramCard: null,
  ctaLabel: "",
  ctaUrl: "",
};

function draftToInput(d: EmailDraftRecord | null): EmailDraftInput {
  if (!d) return EMPTY_INPUT;
  return {
    subject: d.subject,
    previewText: d.previewText,
    heroImageKey: d.heroImageKey,
    bodyMarkdown: d.bodyMarkdown,
    productSlugs: d.productSlugs,
    instagramCard: d.instagramCard,
    ctaLabel: d.ctaLabel,
    ctaUrl: d.ctaUrl,
  };
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

interface Props {
  initial: EmailDraftRecord | null;
  configured: boolean;
  from: string;
  replyTo: string;
  site: { name: string; url: string; contactEmail: string };
  products: EmailProductCard[];
  siteImages: EmailImageOption[];
  activeSubscriberCount: number | null;
  onBack: () => void;
  onSaved: (draft: EmailDraftRecord, drafts: EmailDraftRecord[]) => void;
  onDeleted: (drafts: EmailDraftRecord[]) => void;
}

export function EmailComposer({
  initial,
  configured,
  from,
  replyTo,
  site,
  products,
  siteImages,
  activeSubscriberCount,
  onBack,
  onSaved,
  onDeleted,
}: Props) {
  const session = useAdminSession();
  const [record, setRecord] = useState<EmailDraftRecord | null>(initial);
  const [form, setForm] = useState<EmailDraftInput>(() => draftToInput(initial));
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() => JSON.stringify(draftToInput(initial)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "error" | "success" | "info"; text: string } | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "test" | "send" | "cancel" | "delete" | "duplicate">("");
  const [previewWidth, setPreviewWidth] = useState<"desktop" | "mobile">("desktop");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pickingInstagram, setPickingInstagram] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const readOnly = record !== null && record.status !== "draft";
  const dirty = !readOnly && JSON.stringify(form) !== savedSnapshot;
  useUnsavedWarning(dirty);

  const update = <K extends keyof EmailDraftInput>(key: K, value: EmailDraftInput[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products]);
  const selectedProducts = useMemo(
    () => form.productSlugs.map((s) => productBySlug.get(s)).filter((p): p is EmailProductCard => Boolean(p)),
    [form.productSlugs, productBySlug],
  );

  const previewHtml = useMemo(
    () =>
      renderBroadcastEmail({
        draft: form,
        products: selectedProducts,
        site,
        mode: "preview",
      }).html,
    [form, selectedProducts, site],
  );

  function toggleProduct(slug: string) {
    if (readOnly) return;
    if (form.productSlugs.includes(slug)) {
      update(
        "productSlugs",
        form.productSlugs.filter((s) => s !== slug),
      );
    } else if (form.productSlugs.length < MAX_FEATURED_PRODUCTS) {
      update("productSlugs", [...form.productSlugs, slug]);
    }
  }

  function moveProduct(index: number, delta: -1 | 1) {
    const next = [...form.productSlugs];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update("productSlugs", next);
  }

  /** Saves new or dirty drafts first and returns the persisted record. */
  async function persistDraft(): Promise<EmailDraftRecord | null> {
    setErrors({});
    setNotice(null);
    try {
      const res = record
        ? await adminFetch<{ draft: EmailDraftRecord; drafts: EmailDraftRecord[] }>(`/emails/drafts/${record.id}`, {
            method: "PUT",
            body: { draft: form, updatedAt: record.updatedAt },
          })
        : await adminFetch<{ draft: EmailDraftRecord; drafts: EmailDraftRecord[] }>("/emails/drafts", {
            method: "POST",
            body: { draft: form },
          });
      setRecord(res.draft);
      const nextInput = draftToInput(res.draft);
      setForm(nextInput);
      setSavedSnapshot(JSON.stringify(nextInput));
      onSaved(res.draft, res.drafts);
      return res.draft;
    } catch (err) {
      if (err instanceof AdminApiError) {
        setErrors(err.fields);
        setNotice({ tone: "error", text: err.message });
      } else {
        setNotice({ tone: "error", text: "Could not save draft." });
      }
      return null;
    }
  }

  async function handleSave() {
    setBusy("save");
    const saved = await persistDraft();
    setBusy("");
    if (saved) setNotice({ tone: "success", text: "Draft saved." });
  }

  function validateReady(): boolean {
    const checked = emailDraftReadySchema.safeParse(form);
    if (!checked.success) {
      setErrors(fieldErrors(checked.error));
      setNotice({ tone: "error", text: "Fill in the highlighted fields before sending." });
      return false;
    }
    return true;
  }

  async function handleSendTest() {
    if (!readOnly && !validateReady()) return;
    setBusy("test");
    setNotice(null);
    try {
      let current = record;
      if (!current || dirty) {
        current = await persistDraft();
        if (!current) return;
      }
      const res = await adminFetch<{ ok: true; sentTo: string; simulated?: boolean }>(`/emails/drafts/${current.id}/test`, {
        method: "POST",
      });
      setNotice({
        tone: "success",
        text: res.simulated
          ? `RESEND_API_KEY is blank locally — test email for ${res.sentTo} was printed to the terminal.`
          : `Test email sent to ${res.sentTo}.`,
      });
    } catch (err) {
      if (err instanceof AdminApiError) {
        setErrors(err.fields);
        setNotice({ tone: "error", text: err.message });
      } else {
        setNotice({ tone: "error", text: "Could not send test email." });
      }
    } finally {
      setBusy("");
    }
  }

  async function handleDispatch(scheduledAt?: string) {
    if (!validateReady()) {
      setConfirmSend(false);
      setScheduling(false);
      return;
    }
    setBusy("send");
    setNotice(null);
    try {
      let current = record;
      if (!current || dirty) {
        current = await persistDraft();
        if (!current) return;
      }
      const res = await adminFetch<{ draft: EmailDraftRecord; drafts: EmailDraftRecord[] }>(`/emails/drafts/${current.id}/send`, {
        method: "POST",
        body: scheduledAt ? { scheduledAt } : {},
      });
      setRecord(res.draft);
      setConfirmSend(false);
      setScheduling(false);
      onSaved(res.draft, res.drafts);
      setNotice({
        tone: "success",
        text: scheduledAt ? `Scheduled for ${formatDateTime(res.draft.scheduledAt)}.` : "Broadcast queued for delivery!",
      });
    } catch (err) {
      if (err instanceof AdminApiError) {
        setErrors(err.fields);
        setNotice({ tone: "error", text: err.message });
      } else {
        setNotice({ tone: "error", text: "Could not send broadcast." });
      }
    } finally {
      setBusy("");
    }
  }

  async function handleCancelSchedule() {
    if (!record) return;
    setBusy("cancel");
    setNotice(null);
    try {
      const res = await adminFetch<{ draft: EmailDraftRecord; drafts: EmailDraftRecord[] }>(`/emails/drafts/${record.id}/cancel`, {
        method: "POST",
      });
      setRecord(res.draft);
      const nextInput = draftToInput(res.draft);
      setForm(nextInput);
      setSavedSnapshot(JSON.stringify(nextInput));
      onSaved(res.draft, res.drafts);
      setNotice({
        tone: "success",
        text: res.draft.status === "draft" ? "Schedule canceled — you can edit and reschedule this draft." : "Broadcast canceled.",
      });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Could not cancel broadcast." });
    } finally {
      setBusy("");
    }
  }

  async function handleDuplicate() {
    if (!record) return;
    setBusy("duplicate");
    setNotice(null);
    try {
      const res = await adminFetch<{ draft: EmailDraftRecord; drafts: EmailDraftRecord[] }>(`/emails/drafts/${record.id}/duplicate`, {
        method: "POST",
      });
      setRecord(res.draft);
      const nextInput = draftToInput(res.draft);
      setForm(nextInput);
      setSavedSnapshot(JSON.stringify(nextInput));
      onSaved(res.draft, res.drafts);
      setNotice({ tone: "success", text: "Duplicated into a new draft." });
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Could not duplicate email." });
    } finally {
      setBusy("");
    }
  }

  async function handleDelete() {
    if (!record) return;
    setBusy("delete");
    try {
      const res = await adminFetch<{ drafts: EmailDraftRecord[] }>(`/emails/drafts/${record.id}`, { method: "DELETE" });
      onDeleted(res.drafts);
    } catch (err) {
      setNotice({ tone: "error", text: err instanceof Error ? err.message : "Could not delete draft." });
      setConfirmDelete(false);
      setBusy("");
    }
  }

  const badge = STATUS_BADGE[record?.status ?? "draft"];

  return (
    <div style={{ paddingBottom: 96 }}>
      <button
        type="button"
        className="admin-back"
        style={{ background: "none", border: 0, padding: 0 }}
        onClick={() => {
          if (!dirty || window.confirm("You have unsaved changes. Leave this draft?")) onBack();
        }}
      >
        ← Back to emails
      </button>

      <div className="admin-pagehead">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1>{record ? record.subject || "Untitled draft" : "New email"}</h1>
            <span className={badge.className}>{badge.label}</span>
          </div>
          <p className="muted">
            From {from} · Replies go to {replyTo}
            {record?.status === "scheduled" && record.scheduledAt ? ` · Scheduled for ${formatDateTime(record.scheduledAt)}` : ""}
            {record?.status === "sent" && record.sentAt ? ` · Sent ${formatDateTime(record.sentAt)}` : ""}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {record && (record.status === "scheduled" || record.status === "queued") && (
            <button type="button" className="btn btn--danger-outline btn--sm" disabled={!!busy} onClick={handleCancelSchedule}>
              {busy === "cancel" ? "Canceling…" : record.status === "scheduled" ? "Cancel schedule & edit" : "Cancel send"}
            </button>
          )}
          {record && readOnly && (
            <button type="button" className="btn btn--outline btn--sm" disabled={!!busy} onClick={handleDuplicate}>
              {busy === "duplicate" ? "Duplicating…" : "Duplicate as draft"}
            </button>
          )}
        </div>
      </div>

      {!configured && (
        <Banner tone="info">
          Resend marketing isn’t configured yet (set <code>RESEND_API_KEY</code> and <code>RESEND_SEGMENT_ID</code>). You can still draft, preview, and test-send locally.
        </Banner>
      )}
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}

      <div className="admin-email-composer">
        <div>
          <Card title="Message">
            <Field label="Subject" error={errors.subject} hint="Shown as the email subject line.">
              <TextInput
                value={form.subject}
                disabled={readOnly}
                invalid={!!errors.subject}
                maxLength={200}
                placeholder="New seasonal pieces just landed"
                onChange={(e) => update("subject", e.target.value)}
              />
            </Field>

            <Field label="Preview text (optional)" error={errors.previewText} hint="Short snippet shown next to the subject in Gmail and Apple Mail.">
              <TextInput
                value={form.previewText}
                disabled={readOnly}
                invalid={!!errors.previewText}
                maxLength={240}
                placeholder="Fresh colours, made to order in Melbourne."
                onChange={(e) => update("previewText", e.target.value)}
              />
            </Field>

            <Field
              label="Body"
              error={errors.bodyMarkdown}
              hint="Supports Markdown: **bold**, *italic*, ## Headings, - bullet lists, and [Shop now](/seasonal)."
            >
              <TextArea
                rows={10}
                value={form.bodyMarkdown}
                disabled={readOnly}
                invalid={!!errors.bodyMarkdown}
                maxLength={20000}
                placeholder={"Hi everyone,\n\nWe just added a few new pieces to the studio…"}
                onChange={(e) => update("bodyMarkdown", e.target.value)}
              />
            </Field>
          </Card>

          <Card title="Hero image (optional)" description="Shown at the top of the email under your logo.">
            {form.heroImageKey && (
              <div style={{ marginBottom: 14 }}>
                <img className="admin-preview admin-preview--frame" style={{ aspectRatio: "16 / 9" }} src={mediaUrl(form.heroImageKey)} alt="" />
              </div>
            )}
            {errors.heroImageKey && <p className="admin-field__error" role="alert">{errors.heroImageKey}</p>}
            {!readOnly && (
              <div className="admin-email-image-controls">
                <Select
                  aria-label="Choose an existing photo"
                  value={siteImages.some((img) => img.key === form.heroImageKey) ? form.heroImageKey ?? "" : ""}
                  onChange={(e) => update("heroImageKey", e.target.value || null)}
                >
                  <option value="">{form.heroImageKey ? "Custom uploaded photo" : "No hero image"}</option>
                  {siteImages.map((img) => (
                    <option key={img.key} value={img.key}>
                      {img.label}
                    </option>
                  ))}
                </Select>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => setUploadingImage(true)}>
                  Upload photo
                </button>
                {form.heroImageKey && (
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => update("heroImageKey", null)}>
                    Remove
                  </button>
                )}
              </div>
            )}
          </Card>

          <Card title="Featured products (optional)" description={`Choose up to ${MAX_FEATURED_PRODUCTS} pieces to display as cards with photos, prices and links.`}>
            {selectedProducts.length > 0 && (
              <ul className="admin-items">
                {selectedProducts.map((p, idx) => (
                  <li key={p.slug} className="admin-item">
                    <img className="admin-item__thumb" src={mediaUrl(p.imageKey)} alt="" />
                    <div className="admin-item__main">
                      <div className="admin-item__label">{p.name}</div>
                      <div className="admin-item__tag">
                        {p.fromPrice ? "From " : ""}
                        {formatPrice(p.priceCents)}
                      </div>
                    </div>
                    {!readOnly && (
                      <div className="admin-item__actions">
                        <button type="button" className="admin-iconbtn" aria-label="Move up" disabled={idx === 0} onClick={() => moveProduct(idx, -1)}>
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-iconbtn"
                          aria-label="Move down"
                          disabled={idx === selectedProducts.length - 1}
                          onClick={() => moveProduct(idx, 1)}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="admin-iconbtn admin-iconbtn--danger"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => toggleProduct(p.slug)}
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {!readOnly && (
              <div className="admin-product-picker">
                {products.map((p) => {
                  const chosen = form.productSlugs.includes(p.slug);
                  const maxed = !chosen && form.productSlugs.length >= MAX_FEATURED_PRODUCTS;
                  return (
                    <button
                      key={p.slug}
                      type="button"
                      className={`admin-product-chip${chosen ? " is-selected" : ""}`}
                      disabled={maxed}
                      onClick={() => toggleProduct(p.slug)}
                    >
                      <img src={mediaUrl(p.imageKey)} alt="" />
                      <span>{p.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card
            title="Instagram post preview (optional)"
            description="Include a clickable preview card for one of your recent Instagram posts. Its thumbnail is saved to your media bucket so it never expires."
          >
            {form.instagramCard ? (
              <div className="admin-ig-selected">
                <img className="admin-ig-selected__thumb" src={mediaUrl(form.instagramCard.imageKey)} alt="" />
                <div className="admin-ig-selected__body">
                  <Field label="Caption snippet" hint="Shown beneath the Instagram photo in the email.">
                    <TextArea
                      rows={3}
                      maxLength={280}
                      disabled={readOnly}
                      value={form.instagramCard.caption}
                      onChange={(e) =>
                        update("instagramCard", form.instagramCard ? { ...form.instagramCard, caption: e.target.value } : null)
                      }
                    />
                  </Field>
                  <p className="muted" style={{ fontSize: "0.85rem", margin: "0 0 10px", overflowWrap: "anywhere" }}>
                    Link:{" "}
                    <a href={form.instagramCard.permalink} target="_blank" rel="noreferrer">
                      {form.instagramCard.permalink}
                    </a>
                  </p>
                  {!readOnly && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => setPickingInstagram(true)}>
                        Change post
                      </button>
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => update("instagramCard", null)}>
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              !readOnly && (
                <button type="button" className="btn btn--outline btn--sm" onClick={() => setPickingInstagram(true)}>
                  Pick an Instagram post
                </button>
              )
            )}
            {errors.instagramCard && <p className="admin-field__error" role="alert">{errors.instagramCard}</p>}
          </Card>

          <Card title="Call-to-action button (optional)" description="Add a burgundy button at the bottom of the email.">
            <div className="admin-row">
              <Field label="Button label" error={errors.ctaLabel}>
                <TextInput
                  value={form.ctaLabel}
                  disabled={readOnly}
                  invalid={!!errors.ctaLabel}
                  maxLength={80}
                  placeholder="Shop the range"
                  onChange={(e) => update("ctaLabel", e.target.value)}
                />
              </Field>
              <Field label="Link" error={errors.ctaUrl} hint="Use a page like /seasonal or a full https:// link.">
                <TextInput
                  value={form.ctaUrl}
                  disabled={readOnly}
                  invalid={!!errors.ctaUrl}
                  maxLength={500}
                  placeholder="/seasonal"
                  onChange={(e) => update("ctaUrl", e.target.value)}
                />
              </Field>
            </div>
            {!readOnly && (
              <div className="admin-chips">
                {[
                  { label: "Shop Seasonal", url: "/seasonal" },
                  { label: "Shop Core", url: "/core" },
                  { label: "Visit the shop", url: "/" },
                ].map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    className="admin-chip"
                    onClick={() => {
                      if (!form.ctaLabel) update("ctaLabel", preset.label);
                      update("ctaUrl", preset.url);
                    }}
                  >
                    {preset.url}
                  </button>
                ))}
              </div>
            )}
          </Card>

          {record && (record.status === "draft" || record.status === "canceled") && (
            <Card title="Delete">
              {confirmDelete ? (
                <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  <span>Permanently delete this draft?</span>
                  <button type="button" className="btn btn--danger btn--sm" disabled={!!busy} onClick={handleDelete}>
                    {busy === "delete" ? "Deleting…" : "Yes, delete"}
                  </button>
                  <button type="button" className="btn btn--outline btn--sm" disabled={!!busy} onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" className="btn btn--danger-outline btn--sm" onClick={() => setConfirmDelete(true)}>
                  Delete draft
                </button>
              )}
            </Card>
          )}
        </div>

        <aside className="admin-email-preview">
          <div className="admin-card" style={{ padding: 16 }}>
            <div className="admin-email-preview__head">
              <strong>Live preview</strong>
              <div className="admin-tabs" style={{ marginBottom: 0 }}>
                <button
                  type="button"
                  className="admin-tab"
                  aria-pressed={previewWidth === "desktop"}
                  onClick={() => setPreviewWidth("desktop")}
                  style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                >
                  Desktop
                </button>
                <button
                  type="button"
                  className="admin-tab"
                  aria-pressed={previewWidth === "mobile"}
                  onClick={() => setPreviewWidth("mobile")}
                  style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                >
                  Mobile
                </button>
              </div>
            </div>
            <div className="admin-email-preview__inbox">
              <div>
                <strong>{from}</strong>
              </div>
              <div>{form.subject || <span className="muted">(No subject yet)</span>}</div>
              {form.previewText && <div className="muted">{form.previewText}</div>}
            </div>
            <div className={`admin-email-preview__viewport admin-email-preview__viewport--${previewWidth}`}>
              <iframe title="Email preview" sandbox="" srcDoc={previewHtml} className="admin-email-preview__frame" />
            </div>
          </div>
        </aside>
      </div>

      {!readOnly && (
        <div className="admin-savebar">
          <span className="admin-savebar__status" role="status">
            {busy === "save"
              ? "Saving…"
              : busy === "test"
                ? "Sending test…"
                : busy === "send"
                  ? "Sending…"
                  : dirty
                    ? "Unsaved changes"
                    : record
                      ? "Draft saved"
                      : "New draft"}
          </span>
          <button type="button" className="btn btn--outline btn--sm" disabled={!!busy} onClick={handleSave}>
            Save draft
          </button>
          <button type="button" className="btn btn--outline btn--sm" disabled={!!busy} onClick={handleSendTest}>
            Send test to me
          </button>
          <button
            type="button"
            className="btn btn--outline btn--sm"
            disabled={!!busy || !configured}
            onClick={() => {
              if (validateReady()) setScheduling(true);
            }}
          >
            Schedule…
          </button>
          <button
            type="button"
            className="btn btn--sm"
            disabled={!!busy || !configured}
            onClick={() => {
              if (validateReady()) setConfirmSend(true);
            }}
          >
            Send now…
          </button>
        </div>
      )}

      {uploadingImage && (
        <ImageCropDialog
          slot="email"
          title="Upload email banner"
          onClose={() => setUploadingImage(false)}
          onDone={(image) => {
            update("heroImageKey", image.key);
            setUploadingImage(false);
          }}
        />
      )}

      {pickingInstagram && (
        <InstagramPostModal
          onClose={() => setPickingInstagram(false)}
          onSelected={(card) => {
            update("instagramCard", card);
            setPickingInstagram(false);
          }}
        />
      )}

      {confirmSend && (
        <Modal title="Send broadcast now?" onClose={() => setConfirmSend(false)}>
          <p>
            <strong>Subject:</strong> {form.subject}
          </p>
          <p>
            {activeSubscriberCount !== null
              ? `This will immediately email all ${activeSubscriberCount} active ${activeSubscriberCount === 1 ? "subscriber" : "subscribers"} in your Resend list.`
              : "This will immediately email everyone subscribed in your Resend list."}
          </p>
          <p className="muted" style={{ fontSize: "0.9rem" }}>
            Tip: Use “Send test to me” ({session.email}) first if you haven’t checked how it looks in your inbox.
          </p>
          <div className="admin-modal__actions">
            <button type="button" className="btn btn--outline btn--sm" disabled={busy === "send"} onClick={() => setConfirmSend(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn--sm" disabled={busy === "send"} onClick={() => void handleDispatch()}>
              {busy === "send" ? "Sending…" : "Yes, send now"}
            </button>
          </div>
        </Modal>
      )}

      {scheduling && (
        <ScheduleModal
          subject={form.subject}
          activeSubscriberCount={activeSubscriberCount}
          busy={busy === "send"}
          onClose={() => setScheduling(false)}
          onConfirm={(iso) => void handleDispatch(iso)}
        />
      )}
    </div>
  );
}

function ScheduleModal({
  subject,
  activeSubscriberCount,
  busy,
  onClose,
  onConfirm,
}: {
  subject: string;
  activeSubscriberCount: number | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (iso: string) => void;
}) {
  const defaultTime = useMemo(() => new Date(Date.now() + 60 * 60 * 1000), []);
  const minTime = useMemo(() => new Date(Date.now() + 2 * 60 * 1000), []);
  const maxTime = useMemo(() => new Date(Date.now() + MAX_SCHEDULE_DAYS * 86_400_000 - 60_000), []);
  const [localValue, setLocalValue] = useState(() => toLocalDateTimeInput(defaultTime));
  const [error, setError] = useState("");

  const parsedIso = useMemo(() => {
    if (!localValue) return null;
    const ms = Date.parse(localValue);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }, [localValue]);

  function submit() {
    if (!parsedIso) {
      setError("Choose a valid date and time.");
      return;
    }
    const checked = validateScheduledAt(parsedIso);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setError("");
    onConfirm(checked.iso);
  }

  return (
    <Modal title="Schedule broadcast" onClose={onClose}>
      <p>
        <strong>Subject:</strong> {subject}
      </p>
      <Field
        label="Send date & time"
        error={error}
        hint={`Up to ${MAX_SCHEDULE_DAYS} days ahead. ${parsedIso ? `Melbourne time: ${formatDateTime(parsedIso)}.` : ""}`}
      >
        <input
          type="datetime-local"
          className="admin-input"
          value={localValue}
          min={toLocalDateTimeInput(minTime)}
          max={toLocalDateTimeInput(maxTime)}
          onChange={(e) => {
            setLocalValue(e.target.value);
            setError("");
          }}
        />
      </Field>
      {activeSubscriberCount !== null && (
        <p className="muted" style={{ fontSize: "0.9rem" }}>
          Resend will deliver this to everyone subscribed at send time (currently {activeSubscriberCount} active).
        </p>
      )}
      <div className="admin-modal__actions">
        <button type="button" className="btn btn--outline btn--sm" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--sm" disabled={busy} onClick={submit}>
          {busy ? "Scheduling…" : "Schedule broadcast"}
        </button>
      </div>
    </Modal>
  );
}

interface InstagramFeedItem {
  id: string;
  type: "image" | "video" | "carousel";
  imageUrl: string;
  permalink: string;
  caption: string;
}

function InstagramPostModal({
  onClose,
  onSelected,
}: {
  onClose: () => void;
  onSelected: (card: EmailInstagramCard) => void;
}) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ready"; configured: boolean; handle: string; posts: InstagramFeedItem[] }
  >({ status: "loading" });
  const [pickingId, setPickingId] = useState<string | null>(null);
  const [pickError, setPickError] = useState("");

  useEffect(() => {
    adminFetch<{ configured: boolean; handle: string; posts: InstagramFeedItem[] }>("/emails/instagram").then(
      (res) => setState({ status: "ready", ...res }),
      (err: Error) => setState({ status: "error", message: err.message }),
    );
  }, []);

  async function pick(postId: string) {
    setPickingId(postId);
    setPickError("");
    try {
      const res = await adminFetch<{ card: EmailInstagramCard }>("/emails/instagram-snapshot", {
        method: "POST",
        body: { postId },
      });
      onSelected(res.card);
    } catch (err) {
      setPickError(err instanceof Error ? err.message : "Could not attach Instagram post.");
      setPickingId(null);
    }
  }

  return (
    <Modal title="Pick an Instagram post" onClose={onClose}>
      {pickError && <Banner>{pickError}</Banner>}
      {state.status === "loading" ? (
        <p className="muted" role="status">Loading recent posts…</p>
      ) : state.status === "error" ? (
        <Banner>{state.message}</Banner>
      ) : !state.configured ? (
        <p className="muted">Instagram isn’t configured in this environment (set <code>IG_TOKEN</code>).</p>
      ) : state.posts.length === 0 ? (
        <p className="muted">No Instagram posts found yet.</p>
      ) : (
        <>
          <p className="muted" style={{ marginTop: 0, fontSize: "0.9rem" }}>
            Click a post{state.handle ? ` from @${state.handle}` : ""} to add a permanent preview card to your email.
          </p>
          <div className="admin-ig-grid">
            {state.posts.map((post) => (
              <button
                key={post.id}
                type="button"
                className="admin-ig-tile"
                disabled={pickingId !== null}
                onClick={() => void pick(post.id)}
              >
                <img src={post.imageUrl} alt={post.caption.slice(0, 60) || "Instagram post"} />
                {post.type === "video" && <span className="admin-ig-tile__badge">Reel</span>}
                {pickingId === post.id && <span className="admin-ig-tile__busy">Saving…</span>}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="admin-modal__actions">
        <button type="button" className="btn btn--outline btn--sm" disabled={pickingId !== null} onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
