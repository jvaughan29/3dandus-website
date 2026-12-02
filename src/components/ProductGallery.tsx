"use client";

import { useRef, useState } from "react";
import { isStudioShot } from "@/lib/images";

const studio = (src: string) => (isStudioShot(src) ? "studio" : undefined);

export function ProductGallery({ images, alt }: { images: string[]; alt: string }) {
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);

  const goTo = (i: number) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="gallery">
      <div
        className="gallery__main"
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          setIndex(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {images.map((src, i) => (
          <img key={src} src={src} alt={i === 0 ? alt : `${alt} (${i + 1})`} className={studio(src)} />
        ))}
      </div>
      {images.length > 1 && (
        <div className="gallery__thumbs">
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              className="gallery__thumb"
              aria-label={`Show image ${i + 1}`}
              aria-current={i === index}
              onClick={() => goTo(i)}
            >
              <img src={src} alt="" className={studio(src)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
