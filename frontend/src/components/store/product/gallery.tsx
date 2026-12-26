"use client";

import { useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { ProductPhoto } from "@/components/store/product-photo";
import type { ProductImage } from "@/shared/types/catalog";

/** Main photo with thumbnails; swipe between photos on touch screens. */
export function Gallery({ images, name }: { images: ProductImage[]; name: string }) {
  const [active, setActive] = useState(0);
  const touchX = useRef<number | null>(null);
  const many = images.length > 1;
  const go = (n: number) => setActive((n + images.length) % images.length);

  return (
    <div className="min-w-0">
      <div
        className="relative aspect-square overflow-hidden rounded-card bg-grey-50"
        onTouchStart={(e) => {
          touchX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          const end = e.changedTouches[0]?.clientX;
          touchX.current = null;
          if (!many || start === null || end === undefined || Math.abs(end - start) < 40) return;
          go(active + (end < start ? 1 : -1));
        }}
      >
        {images.map((img, i) => (
          <div
            key={`${img.src ?? "placeholder"}-${i}`}
            aria-hidden={i !== active}
            className={cn("absolute inset-0 transition-opacity duration-200 ease-standard", i === active ? "opacity-100" : "opacity-0")}
          >
            <ProductPhoto image={img} sizes="(min-width: 960px) 50vw, 100vw" preload={i === 0} />
          </div>
        ))}
        {many && (
          <span className="absolute right-3 bottom-3 rounded-full bg-grey-950/70 px-2.5 py-1 text-xs font-semibold text-white tabular md:hidden">
            {active + 1} / {images.length}
          </span>
        )}
      </div>
      {many && (
        <ul className="mt-3 flex gap-2.5" aria-label={`${name} photos`}>
          {images.map((img, i) => (
            <li key={`${img.src ?? "placeholder"}-thumb-${i}`}>
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Show photo ${i + 1} of ${images.length}`}
                aria-current={i === active ? "true" : undefined}
                className={cn(
                  "relative block size-[76px] overflow-hidden rounded-tile bg-grey-50 transition-shadow",
                  i === active ? "shadow-[0_0_0_2px_var(--color-grey-900)]" : "shadow-[0_0_0_1px_var(--color-border)] hover:shadow-[0_0_0_1px_var(--color-grey-400)]",
                )}
              >
                <ProductPhoto image={img} sizes="76px" compact />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
