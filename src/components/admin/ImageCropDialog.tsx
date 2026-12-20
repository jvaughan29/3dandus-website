"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { adminUpload } from "@/lib/admin-api";
import { centred, clampOffset, coverScale, cropRect, outputSize, rescale } from "@/lib/crop";
import { decodeImage, encodeImage, renderCrop } from "@/lib/encode-image";
import { IMAGE_SLOTS, type ImageSlot } from "@shared/media";
import { Banner, Modal } from "./form";

export interface UploadedImage {
  key: string;
  thumbKey: string | null;
}

interface Source {
  bitmap: ImageBitmap;
  url: string;
}
interface View {
  scale: number;
  ox: number;
  oy: number;
}

const MAX_ZOOM = 4;

/** Pick a photo, frame it in a fixed-shape window, then resize, convert to WebP and upload it. */
export function ImageCropDialog({ slot, title, onClose, onDone }: { slot: ImageSlot; title: string; onClose: () => void; onDone: (image: UploadedImage) => void }) {
  const spec = IMAGE_SLOTS[slot];
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [vw, setVw] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const vh = vw / spec.aspect;

  useEffect(
    () => () => {
      if (source) URL.revokeObjectURL(source.url);
    },
    [source],
  );

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setVw(el.clientWidth));
    observer.observe(el);
    setVw(el.clientWidth);
    return () => observer.disconnect();
  }, [source]);

  const geometry = (scale: number) => ({ iw: source!.bitmap.width, ih: source!.bitmap.height, vw, vh, scale });

  // Frame the middle of the photo whenever a photo is chosen or the window changes size.
  useEffect(() => {
    if (!source || !vw) return;
    const scale = coverScale(source.bitmap.width, source.bitmap.height, vw, vh);
    setView({ scale, ...centred({ iw: source.bitmap.width, ih: source.bitmap.height, vw, vh, scale }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, vw]);

  async function choose(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError("Choose a JPEG, PNG or WebP photo.");
    try {
      const bitmap = await decodeImage(file);
      setView(null);
      setSource({ bitmap, url: URL.createObjectURL(file) });
    } catch {
      setError("That file couldn't be read as an image.");
    }
  }

  const min = source && vw ? coverScale(source.bitmap.width, source.bitmap.height, vw, vh) : 1;
  const zoom = view ? view.scale / min : 1;
  const move = (dx: number, dy: number, from: { ox: number; oy: number }) =>
    setView((v) => v && { ...v, ...clampOffset(from.ox + dx, from.oy + dy, geometry(v.scale)) });

  async function apply() {
    if (!source || !view) return;
    const rect = cropRect(view.ox, view.oy, geometry(view.scale));
    const full = outputSize(rect.sw, spec.maxWidth, spec.aspect);
    if (full.width < spec.minWidth) {
      return setError(`The cropped photo is only ${full.width}px wide and this spot needs at least ${spec.minWidth}px. Zoom out or choose a larger photo.`);
    }
    setBusy(true);
    setError("");
    try {
      const fullBlob = await encodeImage(renderCrop(source.bitmap, rect, full.width, full.height), spec.maxBytes);
      const { key } = await adminUpload(slot, fullBlob);

      let thumbKey: string | null = null;
      if (spec.thumb) {
        const thumbSpec = IMAGE_SLOTS[spec.thumb];
        const small = outputSize(rect.sw, thumbSpec.maxWidth, thumbSpec.aspect);
        const thumbBlob = await encodeImage(renderCrop(source.bitmap, rect, small.width, small.height), thumbSpec.maxBytes);
        thumbKey = (await adminUpload(spec.thumb, thumbBlob)).key;
      }
      onDone({ key, thumbKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The upload failed.");
      setBusy(false);
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      {error && <Banner>{error}</Banner>}

      {!source ? (
        <label
          className="admin-drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void choose(e.dataTransfer.files[0]);
          }}
        >
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void choose(e.target.files?.[0])} />
          <strong>Choose a photo</strong>
          <span className="muted">or drop one here. JPEG, PNG or WebP.</span>
        </label>
      ) : (
        <>
          <div
            ref={frame}
            className="admin-crop"
            style={{ aspectRatio: String(spec.aspect) }}
            tabIndex={0}
            role="img"
            aria-label="Drag to position the photo. Arrow keys also move it."
            onPointerDown={(e) => {
              if (!view) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy };
            }}
            onPointerMove={(e) => drag.current && move(e.clientX - drag.current.x, e.clientY - drag.current.y, drag.current)}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onKeyDown={(e) => {
              const step = { ArrowLeft: [20, 0], ArrowRight: [-20, 0], ArrowUp: [0, 20], ArrowDown: [0, -20] }[e.key];
              if (!step || !view) return;
              e.preventDefault();
              move(step[0], step[1], view);
            }}
          >
            {view && (
              <img
                src={source.url}
                alt=""
                draggable={false}
                style={{ left: view.ox, top: view.oy, width: source.bitmap.width * view.scale, height: source.bitmap.height * view.scale }}
              />
            )}
          </div>
          <div className="admin-zoom">
            <span aria-hidden="true">−</span>
            <input
              type="range"
              aria-label="Zoom"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoom}
              onChange={(e) => view && setView(rescale(view.ox, view.oy, geometry(view.scale), min * Number(e.target.value)))}
            />
            <span aria-hidden="true">+</span>
          </div>
          <p className="admin-field__hint">
            Drag to move and use the slider to zoom. Your photo is {source.bitmap.width} × {source.bitmap.height}px.
          </p>
        </>
      )}

      <div className="admin-modal__actions">
        {source && (
          <label className="btn btn--outline btn--sm" style={{ marginRight: "auto", cursor: "pointer" }}>
            Different photo
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void choose(e.target.files?.[0])} />
          </label>
        )}
        <button type="button" className="btn btn--outline btn--sm" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn btn--sm" disabled={!source || !view || busy} onClick={apply}>
          {busy ? "Uploading…" : "Use photo"}
        </button>
      </div>
    </Modal>
  );
}
