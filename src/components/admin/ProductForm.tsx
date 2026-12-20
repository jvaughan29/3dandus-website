"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AdminApiError, adminFetch } from "@/lib/admin-api";
import { useDraft } from "@/lib/form-state";
import { mediaUrl } from "@/lib/images";
import { formatDimensions } from "@/lib/specs";
import { formatPrice } from "@shared/pricing";
import { fieldErrors } from "@shared/form";
import type { StoredColour, StoredProduct } from "@shared/rows";
import { productRecordSchema, type ProductRecord } from "@shared/schema";
import { slugify } from "@shared/slug";
import { ImageCropDialog } from "./ImageCropDialog";
import {
  AreaField,
  Banner,
  Card,
  Field,
  FormProvider,
  Modal,
  NullableTextField,
  NumberField,
  SaveBar,
  SelectField,
  Swatch,
  TextField,
  TextInput,
  Toggle,
  useUnsavedWarning,
} from "./form";

export const blankProduct = (): ProductRecord => ({
  slug: "",
  name: "",
  type: "normal",
  summary: "",
  description: "",
  priceCents: 0,
  shippingCents: null,
  sortOrder: 100,
  hidden: true,
  lengthCm: null,
  widthCm: null,
  heightCm: null,
  diameterCm: null,
  dimensionsNote: null,
  printTimeHours: null,
  includes: null,
  careNote: null,
  images: [],
  colourIds: [],
  sizes: [],
});

function move<T>(items: T[], index: number, by: -1 | 1): T[] {
  const next = [...items];
  const target = index + by;
  if (target < 0 || target >= next.length) return items;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Gives new sizes an id from their name (unique within the product). Existing ids never change. */
function withSizeIds(sizes: ProductRecord["sizes"]) {
  const taken = new Set(sizes.map((s) => s.id).filter(Boolean));
  return sizes.map((s) => {
    if (s.id) return s;
    const base = slugify(s.name) || "size";
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return { ...s, id };
  });
}

function prepare(draft: ProductRecord): ProductRecord {
  const sizes = withSizeIds(draft.sizes);
  return { ...draft, sizes, priceCents: sizes.length ? Math.min(...sizes.map((s) => s.priceCents || Infinity)) : draft.priceCents };
}

function validate(draft: ProductRecord): Record<string, string> {
  const result = productRecordSchema.safeParse(prepare(draft));
  const errors = result.success ? {} : fieldErrors(result.error);
  const seen = new Map<string, number>();
  draft.sizes.forEach((s, i) => {
    const key = s.name.trim().toLowerCase();
    if (key && seen.has(key)) errors[`sizes.${i}.name`] = "Size names must be different";
    seen.set(key, i);
  });
  return errors;
}

interface Props {
  mode: "create" | "edit";
  initial: ProductRecord;
  updatedAt?: string;
  colours: StoredColour[];
  defaultShippingCents: number;
  savedAt?: number | null;
  onSaved?: (product: StoredProduct) => void;
  onReload?: () => void;
}

export function ProductForm({ mode, initial, updatedAt, colours, defaultShippingCents, savedAt = null, onSaved, onReload }: Props) {
  const router = useRouter();
  const { draft, set, reset, dirty } = useDraft(initial);
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [attempted, setAttempted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; stale: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingPhoto, setAddingPhoto] = useState(false);
  useUnsavedWarning(dirty);

  const clientErrors = validate(draft);
  const errors = { ...(attempted ? clientErrors : {}), ...serverErrors };
  const hasSizes = draft.sizes.length > 0;
  const colourById = new Map(colours.map((c) => [c.id, c]));
  const chosen = draft.colourIds;
  const colourError = Object.entries(errors).find(([k]) => k.startsWith("colourIds"))?.[1];

  const edit = (path: string, value: unknown) => {
    setServerErrors((e) => (path in e ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== path)) : e));
    set(path, value);
  };
  const form = { draft, set: edit, errors };

  async function save() {
    setAttempted(true);
    setServerErrors({});
    setMessage(null);
    if (Object.keys(clientErrors).length) return;

    const product = prepare(draft);
    setSaving(true);
    try {
      const res =
        mode === "create"
          ? await adminFetch<{ product: StoredProduct }>("/products", { method: "POST", body: { product } })
          : await adminFetch<{ product: StoredProduct }>(`/products/${product.slug}`, { method: "PUT", body: { product, updatedAt } });
      if (mode === "create") router.replace(`/admin/products/edit?slug=${res.product.slug}`);
      else onSaved?.(res.product);
    } catch (err) {
      if (!(err instanceof AdminApiError)) throw err;
      setServerErrors(err.fields);
      setMessage({ text: err.message, stale: err.code === "conflict" });
    } finally {
      setSaving(false);
    }
  }

  const blocked = attempted && Object.keys(errors).length ? "Some fields need attention" : undefined;

  return (
    <FormProvider value={form}>
      {message && (
        <Banner>
          <span>{message.text}</span>
          {message.stale && onReload && (
            <button type="button" className="btn btn--outline btn--sm" onClick={onReload}>
              Reload
            </button>
          )}
        </Banner>
      )}
      {attempted && Object.keys(clientErrors).length > 0 && !message && <Banner>Some fields need attention. They are marked below.</Banner>}

      <div className="admin-editor">
        <div>
          <Card title="Basics">
            <div className="admin-field">
              <label className="admin-field__label" htmlFor="product-name">Name</label>
              <TextInput
                id="product-name"
                invalid={!!errors.name}
                value={draft.name}
                onChange={(e) => {
                  edit("name", e.target.value);
                  if (!slugTouched) edit("slug", slugify(e.target.value));
                }}
              />
              {errors.name && <p className="admin-field__error" role="alert">{errors.name}</p>}
            </div>
            <TextField path="summary" label="Short summary" hint="Shown on product cards and in search results." />
            <AreaField path="description" label="Description" rows={7} hint="Press Enter twice to start a new paragraph." />
          </Card>

          <Card title="Photos" description="The first photo is the main one, shown on cards and in the cart.">
            {errors.images && <p className="admin-field__error" role="alert" style={{ marginBottom: 12 }}>{errors.images}</p>}
            {draft.images.length === 0 ? (
              <p className="admin-empty-inline">No photos yet.</p>
            ) : (
              <ul className="admin-items">
                {draft.images.map((img, i) => (
                  <li key={img.key} className="admin-item">
                    <img className="admin-item__thumb" src={mediaUrl(img.thumbKey ?? img.key)} alt="" />
                    <span className="admin-item__label">{i === 0 ? "Main photo" : `Photo ${i + 1}`}</span>
                    <div className="admin-item__actions">
                      <button type="button" className="admin-iconbtn" aria-label="Move earlier" disabled={i === 0} onClick={() => edit("images", move(draft.images, i, -1))}>↑</button>
                      <button type="button" className="admin-iconbtn" aria-label="Move later" disabled={i === draft.images.length - 1} onClick={() => edit("images", move(draft.images, i, 1))}>↓</button>
                      <button
                        type="button"
                        className="admin-iconbtn admin-iconbtn--danger"
                        aria-label="Remove photo"
                        onClick={() => {
                          const images = draft.images.filter((_, n) => n !== i);
                          edit("images", images);
                          if (images.length === 0) edit("hidden", true);
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setAddingPhoto(true)}>
              Add a photo
            </button>
          </Card>

          <Card title="Colours" description="The first colour is selected by default on the product page.">
            {colourError && <p className="admin-field__error" role="alert" style={{ marginBottom: 12 }}>{colourError}</p>}
            {chosen.length === 0 ? (
              <p className="admin-empty-inline">No colour options. Customers just add it to their cart.</p>
            ) : (
              <ul className="admin-items">
                {chosen.map((id, i) => {
                  const c = colourById.get(id);
                  return (
                    <li key={id} className="admin-item">
                      {c ? <Swatch colour={c} size={28} /> : <Swatch colour={{ hex: "#cccccc" }} size={28} />}
                      <span className="admin-item__label">{c?.name ?? id}</span>
                      {i === 0 && <span className="admin-item__tag">Default</span>}
                      <div className="admin-item__actions">
                        <button type="button" className="admin-iconbtn" aria-label="Move earlier" disabled={i === 0} onClick={() => edit("colourIds", move(chosen, i, -1))}>↑</button>
                        <button type="button" className="admin-iconbtn" aria-label="Move later" disabled={i === chosen.length - 1} onClick={() => edit("colourIds", move(chosen, i, 1))}>↓</button>
                        <button type="button" className="admin-iconbtn admin-iconbtn--danger" aria-label={`Remove ${c?.name ?? id}`} onClick={() => edit("colourIds", chosen.filter((x) => x !== id))}>×</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {colours.some((c) => !chosen.includes(c.id)) && (
              <>
                <p className="admin-subhead">Add a colour</p>
                <div className="admin-chips">
                  {colours
                    .filter((c) => !chosen.includes(c.id))
                    .map((c) => (
                      <button key={c.id} type="button" className="admin-chip" onClick={() => edit("colourIds", [...chosen, c.id])}>
                        <Swatch colour={c} size={20} />
                        {c.name}
                      </button>
                    ))}
                </div>
              </>
            )}
          </Card>

          <Card title="Sizes">
            <div className="admin-field">
              <Toggle
                checked={hasSizes}
                label="This product comes in more than one size"
                onChange={(on) =>
                  edit("sizes", on ? [{ id: "", name: "", priceCents: draft.priceCents, heightCm: null, printTimeHours: null }] : [])
                }
              />
            </div>
            {errors.sizes && <p className="admin-field__error" role="alert">{errors.sizes}</p>}
            {hasSizes && (
              <>
                <ul className="admin-items">
                  {draft.sizes.map((s, i) => (
                    <li key={s.id || `new-${i}`} className="admin-item admin-item--block">
                      <div className="admin-item__head">
                        <span>{i === 0 ? "Size 1 (default)" : `Size ${i + 1}`}</span>
                        <div className="admin-item__actions">
                          <button type="button" className="admin-iconbtn" aria-label="Move earlier" disabled={i === 0} onClick={() => edit("sizes", move(draft.sizes, i, -1))}>↑</button>
                          <button type="button" className="admin-iconbtn" aria-label="Move later" disabled={i === draft.sizes.length - 1} onClick={() => edit("sizes", move(draft.sizes, i, 1))}>↓</button>
                          <button type="button" className="admin-iconbtn admin-iconbtn--danger" aria-label="Remove size" disabled={draft.sizes.length === 1} onClick={() => edit("sizes", draft.sizes.filter((_, n) => n !== i))}>×</button>
                        </div>
                      </div>
                      <div className="admin-row">
                        <TextField path={`sizes.${i}.name`} label="Name" placeholder="e.g. Large" />
                        <NumberField path={`sizes.${i}.priceCents`} label="Price" prefix="$" scale={100} decimals={2} />
                        <NumberField path={`sizes.${i}.heightCm`} label="Height" suffix="cm" hint="Optional" />
                        <NumberField path={`sizes.${i}.printTimeHours`} label="Print time" suffix="hours" hint="Optional" />
                      </div>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="btn btn--outline btn--sm"
                  onClick={() => edit("sizes", [...draft.sizes, { id: "", name: "", priceCents: draft.sizes.at(-1)?.priceCents ?? 0, heightCm: null, printTimeHours: null }])}
                >
                  Add a size
                </button>
              </>
            )}
          </Card>

          <Card title="Details" description="All optional. Anything left blank isn't shown.">
            <NullableTextField path="includes" label="What's included" placeholder="e.g. Set of 4 coasters" />
            <div className="admin-row">
              <NumberField path="lengthCm" label="Length" suffix="cm" />
              <NumberField path="widthCm" label="Width" suffix="cm" />
              <NumberField path="heightCm" label="Height" suffix="cm" />
              <NumberField path="diameterCm" label="Diameter" suffix="cm" />
            </div>
            <NullableTextField
              path="dimensionsNote"
              label="Size note"
              placeholder="e.g. height varies"
              hint={formatDimensions(draft) ? `Shown as: ${formatDimensions(draft)}` : "Shown after the measurements, or on its own."}
            />
            <NumberField path="printTimeHours" label="Print time" suffix="hours" />
            <AreaField path="careNote" label="Care or safety note" rows={3} nullable />
          </Card>
        </div>

        <aside className="admin-editor__side">
          <Card title="Status">
            <div className="admin-field">
              <Toggle
                checked={!draft.hidden}
                label="Visible on the website"
                disabled={draft.images.length === 0}
                onChange={(on) => edit("hidden", !on)}
              />
              <p className="admin-field__hint">
                {draft.images.length === 0 ? "Add a photo before showing this product." : draft.hidden ? "Hidden products have no page and don't appear in search." : "Customers can find and buy this product."}
              </p>
            </div>
            <SelectField
              path="type"
              label="Range"
              options={[
                { value: "normal", label: "Core" },
                { value: "seasonal", label: "Seasonal" },
              ]}
            />
            <NumberField path="sortOrder" label="Display order" decimals={0} hint="Lower numbers come first." />
          </Card>

          <Card title="Price">
            {hasSizes ? (
              <Field label="Price" hint="With several sizes, customers see “from” the lowest size price.">
                <p style={{ margin: 0 }}>From {Number.isFinite(prepare(draft).priceCents) ? formatPrice(prepare(draft).priceCents) : "–"}</p>
              </Field>
            ) : (
              <NumberField path="priceCents" label="Price" prefix="$" scale={100} decimals={2} blankZero />
            )}
            <div className="admin-field">
              <Toggle
                checked={draft.shippingCents !== null}
                label="Custom shipping price"
                onChange={(on) => edit("shippingCents", on ? defaultShippingCents : null)}
              />
              {draft.shippingCents === null && <p className="admin-field__hint">Uses the site's standard {formatPrice(defaultShippingCents)}.</p>}
            </div>
            {draft.shippingCents !== null && <NumberField path="shippingCents" label="Shipping" prefix="$" scale={100} decimals={2} />}
          </Card>

          <Card title="Web address">
            {mode === "create" ? (
              <TextField
                path="slug"
                label="Address"
                hint={`/products/${draft.slug || "…"}. It can't be changed once the product is created.`}
                onInput={() => setSlugTouched(true)}
              />
            ) : (
              <Field label="Address" hint="Can't be changed. To use a different address, create a new product.">
                <p style={{ margin: 0, fontFamily: "ui-monospace, Menlo, monospace", fontSize: "0.9rem" }}>/products/{draft.slug}</p>
              </Field>
            )}
          </Card>

          {mode === "edit" && (
            <section className="admin-card admin-section admin-danger">
              <h2>Delete</h2>
              <p className="muted admin-section__desc">Removes the product from the database. Past orders keep their details. To only take it off the website, use “Visible on the website” instead.</p>
              <button type="button" className="btn btn--danger-outline btn--sm" onClick={() => setDeleting(true)}>
                Delete product
              </button>
            </section>
          )}
        </aside>
      </div>

      <SaveBar dirty={dirty} saving={saving} savedAt={savedAt} onSave={save} onDiscard={() => { reset(); setAttempted(false); setServerErrors({}); setMessage(null); }} label={mode === "create" ? "Create product" : "Save changes"} blocked={blocked} />
      {addingPhoto && (
        <ImageCropDialog
          slot="product"
          title="Add a photo"
          onClose={() => setAddingPhoto(false)}
          onDone={(image) => {
            edit("images", [...draft.images, image]);
            setAddingPhoto(false);
          }}
        />
      )}
      {deleting && <DeleteDialog name={initial.name} slug={initial.slug} onClose={() => setDeleting(false)} />}
    </FormProvider>
  );
}

function DeleteDialog({ name, slug, onClose }: { name: string; slug: string; onClose: () => void }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    try {
      await adminFetch(`/products/${slug}`, { method: "DELETE" });
      router.replace("/admin/products");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete this product.");
      setBusy(false);
    }
  }

  return (
    <Modal title={`Delete ${name}?`} onClose={onClose}>
      {error && <Banner>{error}</Banner>}
      <p>This can't be undone. Type the product name to confirm.</p>
      <Field label={`Type “${name}”`}>
        <TextInput value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </Field>
      <div className="admin-modal__actions">
        <button type="button" className="btn btn--outline btn--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn--danger btn--sm" disabled={busy || typed.trim() !== name} onClick={remove}>
          {busy ? "Deleting…" : "Delete product"}
        </button>
      </div>
    </Modal>
  );
}

