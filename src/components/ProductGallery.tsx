"use client";

import { useState } from "react";
import { isStudioShot } from "@/lib/images";

const studio = (src: string) => (isStudioShot(src) ? "studio" : undefined);

export function ProductGallery({ images, alt }: { images: string[]; alt: string }) {
  const [index, setIndex] = useState(0);
  return (
    <div className="gallery">
      <div className="gallery__main">
        <img src={images[index]} alt={alt} className={studio(images[index])} />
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
              onClick={() => setIndex(i)}
            >
              <img src={src} alt="" className={studio(src)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
