"use client";

import { useState } from "react";
import { Banner, Field, FormProvider, HexInput, Modal, Swatch, TextField, Toggle } from "@/components/admin/form";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { useDraft } from "@/lib/form-state";
import { useAdminResource } from "@/lib/use-admin-resource";
import { fieldErrors } from "@shared/form";
import type { StoredColour } from "@shared/rows";
import { colourInputSchema } from "@shared/schema";
import { slugify } from "@shared/slug";

type ColourRow = StoredColour & { usedBy: { slug: string; name: string }[] };
type Response = { colours: ColourRow[] };

export default function ColoursPage() {
  const { state, reload } = useAdminResource<Response>("/colours");
  const [override, setOverride] = useState<ColourRow[] | null>(null);
  const [editing, setEditing] = useState<ColourRow | "new" | null>(null);

  if (state.status === "loading") return <p className="muted" role="status">Loading…</p>;
  if (state.status === "error") return <Banner>{state.message}</Banner>;
  const colours = override ?? state.data.colours;

  return (
    <>
      <div className="admin-pagehead">
        <div>
          <h1>Colours</h1>
          <p className="muted">The palette products can be offered in.</p>
        </div>
        <button type="button" className="btn" onClick={() => setEditing("new")}>
          Add colour
        </button>
      </div>

      <div className="admin-colours">
        {colours.map((c) => (
          <button key={c.id} type="button" className="admin-colourcard" onClick={() => setEditing(c)}>
            <Swatch colour={c} size={48} />
            <strong>{c.name}</strong>
            <small>{c.hex2 ? `${c.hex} + ${c.hex2}` : c.hex}</small>
            <em>{c.usedBy.length === 0 ? "Not used" : `Used by ${c.usedBy.length} ${c.usedBy.length === 1 ? "product" : "products"}`}</em>
          </button>
        ))}
      </div>

      {editing && (
        <ColourDialog
          colour={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(list) => {
            setOverride(list);
            setEditing(null);
          }}
          onStale={() => {
            setEditing(null);
            setOverride(null);
            reload();
          }}
        />
      )}
    </>
  );
}

function ColourDialog({
  colour,
  onClose,
  onSaved,
  onStale,
}: {
  colour: ColourRow | null;
  onClose: () => void;
  onSaved: (list: ColourRow[]) => void;
  onStale: () => void;
}) {
  const initial = { name: colour?.name ?? "", hex: colour?.hex ?? "#6d161d", hex2: colour?.hex2 ?? null };
  const { draft, set } = useDraft<{ name: string; hex: string; hex2: string | null }>(initial);
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; stale: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const checked = colourInputSchema.safeParse(draft);
  const errors = { ...(attempted && !checked.success ? fieldErrors(checked.error) : {}), ...serverErrors };
  const id = colour?.id ?? slugify(draft.name);

  async function run(request: () => Promise<Response>) {
    setSaving(true);
    setMessage(null);
    try {
      onSaved((await request()).colours);
    } catch (err) {
      if (err instanceof AdminApiError) {
        setServerErrors(err.fields);
        setMessage({ text: err.message, stale: err.code === "conflict" });
      } else throw err;
    } finally {
      setSaving(false);
    }
  }

  const save = () => {
    setAttempted(true);
    setServerErrors({});
    if (!checked.success) return;
    void run(() =>
      colour
        ? adminFetch<Response>(`/colours/${colour.id}`, { method: "PUT", body: { colour: draft, updatedAt: colour.updatedAt } })
        : adminFetch<Response>("/colours", { method: "POST", body: { colour: draft } }),
    );
  };

  const twoTone = draft.hex2 !== null;

  return (
    <Modal title={colour ? "Edit colour" : "Add colour"} onClose={onClose}>
      {message && (
        <Banner>
          <span>{message.text}</span>
          {message.stale && (
            <button type="button" className="btn btn--outline btn--sm" onClick={onStale}>
              Reload
            </button>
          )}
        </Banner>
      )}
      <FormProvider value={{ draft, set, errors }}>
        <TextField
          path="name"
          label="Name"
          hint={id ? `Used internally as “${id}”${colour ? "." : ". This can't be changed later."}` : undefined}
        />
        <Field label={twoTone ? "First colour" : "Colour"} error={errors.hex}>
          <HexInput value={draft.hex} onChange={(v) => set("hex", v)} invalid={!!errors.hex} />
        </Field>
        <div className="admin-field">
          <Toggle
            checked={twoTone}
            onChange={(on) => set("hex2", on ? (draft.hex.toLowerCase() === "#ffffff" ? "#000000" : "#ffffff") : null)}
            label="Two-tone colour"
          />
        </div>
        {twoTone && (
          <Field label="Second colour" error={errors.hex2}>
            <HexInput value={draft.hex2!} onChange={(v) => set("hex2", v)} invalid={!!errors.hex2} />
          </Field>
        )}
      </FormProvider>

      <div className="admin-field" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Swatch colour={draft} size={56} />
        <span className="muted">{draft.name || "Preview"}</span>
      </div>

      {colour && colour.usedBy.length > 0 && (
        <p className="muted" style={{ fontSize: "0.88rem" }}>
          Used by {colour.usedBy.map((p) => p.name).join(", ")}. Remove it from those products to delete it.
        </p>
      )}

      <div className="admin-modal__actions">
        {colour && !confirmDelete && (
          <button type="button" className="btn btn--danger-outline btn--sm" style={{ marginRight: "auto" }} disabled={saving || colour.usedBy.length > 0} onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        )}
        {colour && confirmDelete && (
          <button
            type="button"
            className="btn btn--danger btn--sm"
            style={{ marginRight: "auto" }}
            disabled={saving}
            onClick={() => void run(() => adminFetch<Response>(`/colours/${colour.id}`, { method: "DELETE" }))}
          >
            Yes, delete {colour.name}
          </button>
        )}
        <button type="button" className="btn btn--outline btn--sm" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn--sm" disabled={saving} onClick={save}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </Modal>
  );
}
