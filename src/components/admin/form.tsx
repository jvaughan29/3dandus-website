"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { getIn } from "@/lib/form-state";
import { mediaUrl } from "@/lib/images";
import { swatchBackground } from "@/lib/swatch";
import { IMAGE_SLOTS, type ImageSlot } from "@shared/media";
import { ImageCropDialog } from "./ImageCropDialog";

/* ---------- Layout ---------- */

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`admin-field${error ? " admin-field--error" : ""}`}>
      <label className="admin-field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? <p className="admin-field__error" role="alert">{error}</p> : hint ? <p className="admin-field__hint">{hint}</p> : null}
    </div>
  );
}

export function Card({ title, description, children }: { title?: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="admin-card admin-section">
      {title && <h2>{title}</h2>}
      {description && <p className="muted admin-section__desc">{description}</p>}
      {children}
    </section>
  );
}

export function Banner({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: React.ReactNode }) {
  return (
    <div className={`admin-banner admin-banner--${tone}`} role={tone === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Swatch({ colour, size = 24 }: { colour: { hex: string; hex2?: string | null }; size?: number }) {
  return <span className="admin-swatch" style={{ background: swatchBackground(colour), width: size, height: size }} aria-hidden="true" />;
}

/* ---------- Inputs ---------- */

type InputProps = { id?: string; invalid?: boolean };

export function TextInput({ id, invalid, ...rest }: InputProps & React.InputHTMLAttributes<HTMLInputElement>) {
  return <input id={id} className="admin-input" aria-invalid={invalid || undefined} {...rest} />;
}

export function TextArea({ id, invalid, ...rest }: InputProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea id={id} className="admin-input admin-textarea" aria-invalid={invalid || undefined} {...rest} />;
}

export function Select({ id, invalid, ...rest }: InputProps & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select id={id} className="admin-input" aria-invalid={invalid || undefined} {...rest} />;
}

/** Numbers typed as text so "1." and "" work while typing. `scale` 100 stores dollars as cents. */
export function DecimalInput({
  id,
  value,
  onChange,
  scale = 1,
  decimals,
  prefix,
  suffix,
  invalid,
  disabled,
  placeholder,
  blankZero,
}: InputProps & {
  blankZero?: boolean;
  value: number | null;
  onChange: (value: number | null) => void;
  scale?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  disabled?: boolean;
  placeholder?: string;
}) {
  const toText = (v: number | null) => (v == null || (blankZero && v === 0) ? "" : String(Math.round((v / scale) * 1e6) / 1e6));
  const parse = (t: string) => (t === "" || t === "." ? null : Math.round(Number(t) * scale * 1e6) / 1e6);
  const pattern = new RegExp(`^\\d*\\.?\\d${decimals === undefined ? "*" : `{0,${decimals}}`}$`);

  const [text, setText] = useState(toText(value));
  useEffect(() => {
    setText((t) => ((parse(t) ?? (blankZero ? 0 : null)) === value ? t : toText(value)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="admin-affix">
      {prefix && <span className="admin-affix__text">{prefix}</span>}
      <input
        id={id}
        className="admin-input"
        inputMode="decimal"
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          const t = e.target.value;
          if (!pattern.test(t)) return;
          setText(t);
          onChange(parse(t));
        }}
      />
      {suffix && <span className="admin-affix__text">{suffix}</span>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className={`admin-toggle${disabled ? " admin-toggle--disabled" : ""}`}>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="admin-toggle__track" aria-hidden="true" />
      <span>{label}</span>
    </label>
  );
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Colour picker plus a hex text box. Only valid six-digit values are passed on. */
export function HexInput({ id, value, onChange, invalid }: InputProps & { value: string; onChange: (hex: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText((t) => (normaliseHex(t) === value.toLowerCase() ? t : value)), [value]);
  const bad = text !== "" && !normaliseHex(text);

  return (
    <div className="admin-hex">
      <input type="color" aria-label="Pick a colour" value={HEX.test(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value.toLowerCase())} />
      <input
        id={id}
        className="admin-input"
        value={text}
        maxLength={7}
        spellCheck={false}
        aria-invalid={invalid || bad || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const hex = normaliseHex(e.target.value);
          if (hex) onChange(hex);
        }}
        onBlur={() => setText(value)}
      />
    </div>
  );
}

function normaliseHex(t: string): string | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(t.trim());
  return m ? `#${m[1].toLowerCase()}` : null;
}

/* ---------- Bound fields (read and write the surrounding form's draft by path) ---------- */

interface FormApi {
  draft: unknown;
  set: (path: string, value: unknown) => void;
  errors: Record<string, string>;
}
const FormContext = createContext<FormApi | null>(null);
export const FormProvider = FormContext.Provider;
const useFormApi = () => {
  const api = useContext(FormContext);
  if (!api) throw new Error("Bound fields must be inside a FormProvider");
  return api;
};

interface BoundProps {
  path: string;
  label: string;
  hint?: React.ReactNode;
}

export function TextField({ path, label, hint, ...rest }: BoundProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const { draft, set, errors } = useFormApi();
  const id = useId();
  return (
    <Field label={label} hint={hint} error={errors[path]} htmlFor={id}>
      <TextInput id={id} invalid={!!errors[path]} value={getIn(draft, path) ?? ""} onChange={(e) => set(path, e.target.value)} {...rest} />
    </Field>
  );
}

export function NullableTextField({ path, label, hint, ...rest }: BoundProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const { draft, set, errors } = useFormApi();
  const id = useId();
  return (
    <Field label={label} hint={hint} error={errors[path]} htmlFor={id}>
      <TextInput id={id} invalid={!!errors[path]} value={getIn(draft, path) ?? ""} onChange={(e) => set(path, e.target.value === "" ? null : e.target.value)} {...rest} />
    </Field>
  );
}

export function AreaField({ path, label, hint, rows = 4, nullable }: BoundProps & { rows?: number; nullable?: boolean }) {
  const { draft, set, errors } = useFormApi();
  const id = useId();
  return (
    <Field label={label} hint={hint} error={errors[path]} htmlFor={id}>
      <TextArea
        id={id}
        rows={rows}
        invalid={!!errors[path]}
        value={getIn(draft, path) ?? ""}
        onChange={(e) => set(path, nullable && e.target.value === "" ? null : e.target.value)}
      />
    </Field>
  );
}

export function NumberField({ path, label, hint, suffix, prefix, scale, decimals, placeholder, blankZero }: BoundProps & { suffix?: string; prefix?: string; scale?: number; decimals?: number; placeholder?: string; blankZero?: boolean }) {
  const { draft, set, errors } = useFormApi();
  const id = useId();
  return (
    <Field label={label} hint={hint} error={errors[path]} htmlFor={id}>
      <DecimalInput id={id} invalid={!!errors[path]} value={getIn(draft, path) ?? null} onChange={(v) => set(path, blankZero ? (v ?? 0) : v)} blankZero={blankZero} suffix={suffix} prefix={prefix} scale={scale} decimals={decimals} placeholder={placeholder} />
    </Field>
  );
}

export function SelectField({ path, label, hint, options }: BoundProps & { options: { value: string; label: string }[] }) {
  const { draft, set, errors } = useFormApi();
  const id = useId();
  return (
    <Field label={label} hint={hint} error={errors[path]} htmlFor={id}>
      <Select id={id} value={getIn(draft, path)} onChange={(e) => set(path, e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export function ToggleField({ path, label, hint, disabled }: BoundProps & { disabled?: boolean }) {
  const { draft, set, errors } = useFormApi();
  return (
    <div className="admin-field">
      <Toggle checked={!!getIn(draft, path)} onChange={(v) => set(path, v)} label={label} disabled={disabled} />
      {errors[path] ? <p className="admin-field__error" role="alert">{errors[path]}</p> : hint ? <p className="admin-field__hint">{hint}</p> : null}
    </div>
  );
}

export function ListField({
  path,
  label,
  itemName,
  addLabel,
  newItem,
  min = 0,
  children,
}: {
  path: string;
  label?: string;
  itemName: string;
  addLabel: string;
  newItem: () => unknown;
  min?: number;
  children: (index: number) => React.ReactNode;
}) {
  const { draft, set, errors } = useFormApi();
  const items: unknown[] = getIn(draft, path) ?? [];
  const swap = (i: number, by: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set(path, next);
  };
  return (
    <div className="admin-field">
      {label && <p className="admin-subhead" style={{ marginTop: 0 }}>{label}</p>}
      {errors[path] && <p className="admin-field__error" role="alert">{errors[path]}</p>}
      {items.length === 0 ? (
        <p className="admin-empty-inline">None yet.</p>
      ) : (
        <ul className="admin-items">
          {items.map((_, i) => (
            <li key={i} className="admin-item admin-item--block">
              <div className="admin-item__head">
                <span>{itemName} {i + 1}</span>
                <div className="admin-item__actions">
                  <button type="button" className="admin-iconbtn" aria-label="Move earlier" disabled={i === 0} onClick={() => swap(i, -1)}>↑</button>
                  <button type="button" className="admin-iconbtn" aria-label="Move later" disabled={i === items.length - 1} onClick={() => swap(i, 1)}>↓</button>
                  <button type="button" className="admin-iconbtn admin-iconbtn--danger" aria-label={`Remove ${itemName.toLowerCase()} ${i + 1}`} disabled={items.length <= min} onClick={() => set(path, items.filter((_, n) => n !== i))}>×</button>
                </div>
              </div>
              {children(i)}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn--outline btn--sm" onClick={() => set(path, [...items, newItem()])}>
        {addLabel}
      </button>
    </div>
  );
}

export function ImagePreview({ imageKey, label, slot, onChange }: { imageKey: string; label: string; slot: ImageSlot; onChange: (key: string) => void }) {
  const [replacing, setReplacing] = useState(false);
  return (
    <div className="admin-field">
      <span className="admin-field__label">{label}</span>
      <img className="admin-preview" style={{ aspectRatio: String(IMAGE_SLOTS[slot].aspect) }} src={mediaUrl(imageKey)} alt="" />
      <button type="button" className="btn btn--outline btn--sm" style={{ marginTop: 10 }} onClick={() => setReplacing(true)}>
        Replace image
      </button>
      {replacing && (
        <ImageCropDialog
          slot={slot}
          title={`Replace ${label.toLowerCase()}`}
          onClose={() => setReplacing(false)}
          onDone={(image) => {
            onChange(image.key);
            setReplacing(false);
          }}
        />
      )}
    </div>
  );
}

/* ---------- Dialogs and bars ---------- */

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    ref.current?.querySelector<HTMLElement>("input:not([type=color]):not([type=checkbox]), textarea, select")?.focus();
  }, []);
  return (
    <dialog ref={ref} className="admin-modal" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div className="admin-modal__body">
        <div className="admin-modal__head">
          <h2>{title}</h2>
          <button type="button" className="admin-iconbtn" aria-label="Close" onClick={() => ref.current?.close()}>
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function SaveBar({
  dirty,
  saving,
  savedAt,
  onSave,
  onDiscard,
  label = "Save changes",
  blocked,
}: {
  dirty: boolean;
  saving: boolean;
  savedAt: number | null;
  onSave: () => void;
  onDiscard: () => void;
  label?: string;
  blocked?: string;
}) {
  const [recent, setRecent] = useState(false);
  useEffect(() => {
    if (!savedAt) return;
    setRecent(true);
    const t = setTimeout(() => setRecent(false), 4000);
    return () => clearTimeout(t);
  }, [savedAt]);

  return (
    <div className="admin-savebar">
      <span className="admin-savebar__status" role="status">
        {saving ? "Saving…" : dirty ? blocked || "Unsaved changes" : recent ? "Saved" : "No changes"}
      </span>
      <button type="button" className="btn btn--outline btn--sm" disabled={!dirty || saving} onClick={onDiscard}>
        Discard
      </button>
      <button type="button" className="btn btn--sm" disabled={!dirty || saving} onClick={onSave}>
        {label}
      </button>
    </div>
  );
}

export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);
}
