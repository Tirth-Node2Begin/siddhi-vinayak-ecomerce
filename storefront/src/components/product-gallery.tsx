"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Image from "next/image";
import { useRef, useState } from "react";

/** Swipe, use the arrows, or pick a small photo. The browser's own snap scrolling does the moving. */
export function ProductGallery({ images, position, name }: { images: string[]; position?: string; name: string }) {
  const strip = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const go = (n: number) => strip.current!.scrollTo({ left: n * strip.current!.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const arrow = "grid size-11 place-items-center rounded-full bg-page/70 backdrop-blur-xl transition-colors hover:bg-ink hover:text-page disabled:opacity-40 disabled:hover:bg-page/70 disabled:hover:text-ink";

  return (
    <div role="group" aria-label={`Photos of ${name}`} className="min-w-0">
      <div className="relative overflow-clip rounded-band bg-card">
        <ul ref={strip} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
          {images.map((src, i) => (
            <li key={src} className="relative aspect-square w-full flex-none snap-center">
              <Image src={src} alt={i ? `${name}, photo ${i + 1}` : name} fill preload={i === 0} sizes="(min-width: 960px) 50vw, 100vw" style={{ objectPosition: i ? undefined : position }} className="object-cover" />
            </li>
          ))}
        </ul>
        {images.length > 1 && (
          <div className="absolute right-4 bottom-4 flex gap-2 max-sm:hidden">
            <button type="button" aria-label="Previous photo" disabled={at === 0} onClick={() => go(at - 1)} className={arrow}>
              <ArrowLeft size={19} strokeWidth={1.75} />
            </button>
            <button type="button" aria-label="Next photo" disabled={at === images.length - 1} onClick={() => go(at + 1)} className={arrow}>
              <ArrowRight size={19} strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2.5">
          {images.map((src, i) => (
            <button key={src} type="button" onClick={() => go(i)} aria-label={`Show photo ${i + 1} of ${images.length}`} aria-current={i === at} className={`relative size-[76px] overflow-clip rounded-2xl border-2 transition-[border-color,opacity] ${i === at ? "border-ink" : "border-transparent opacity-60 hover:opacity-100"}`}>
              <Image src={src} alt="" fill sizes="76px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
