"use client";

import { useRef, useState } from "react";
import type { ProductImage } from "@/lib/images";

export function ProductGallery({ images, alt }: { images: ProductImage[]; alt: string }) {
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
        {images.map((img, i) => (
          <img key={img.url} src={img.url} alt={i === 0 ? alt : `${alt} (${i + 1})`} />
        ))}
      </div>
      {images.length > 1 && (
        <div className="gallery__thumbs">
          {images.map((img, i) => (
            <button
              key={img.url}
              type="button"
              className="gallery__thumb"
              aria-label={`Show image ${i + 1}`}
              aria-current={i === index}
              onClick={() => goTo(i)}
            >
              <img src={img.thumbUrl} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
