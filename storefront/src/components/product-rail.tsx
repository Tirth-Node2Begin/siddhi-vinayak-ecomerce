"use client";

import { useLenis } from "lenis/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useMotionValueEvent, useScroll } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { PRODUCTS } from "@/data/store";

import { Reveal } from "./reveal";

const round = "grid size-12 place-items-center rounded-full border border-line-strong transition-colors hover:bg-raised disabled:opacity-35";

const LATEST = PRODUCTS.slice(-8).reverse();
/** Same query as the `pin` variant in globals.css. */
const PIN = "(min-width: 960px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)";

/**
 * The newest products in a sideways row.
 * Desktop: the section stays put and scrolling the page moves the row. Phone, or reduced motion: swipe it.
 */
export function ProductRail() {
  const section = useRef<HTMLElement>(null);
  const rail = useRef<HTMLUListElement>(null);
  const lenis = useLenis();
  const [at, setAt] = useState(0);

  const max = () => rail.current!.scrollWidth - rail.current!.clientWidth;
  const pinned = () => matchMedia(PIN).matches;

  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (p) => {
    if (pinned()) rail.current!.scrollLeft = p * max();
  });

  /** Goes to a point in the row, 0 to 1. While the section is pinned the page does the moving. */
  const go = (to: number, immediate = false) => {
    const p = Math.max(0, Math.min(1, to));
    if (pinned()) {
      const box = section.current!.getBoundingClientRect();
      lenis?.scrollTo(window.scrollY + box.top + p * (box.height - window.innerHeight), { immediate });
    } else rail.current!.scrollTo({ left: p * max(), behavior: immediate ? "auto" : "smooth" });
  };

  return (
    <section ref={section} id="products" className="section relative overflow-x-clip pin:h-[calc(100svh+1500px)] pin:py-0">
      <div className="pin:sticky pin:top-0 pin:flex pin:h-svh pin:flex-col pin:justify-center pin:pt-24">
        <Reveal className="wrap mb-8 flex items-end justify-between gap-6 min-[960px]:mb-10 pin:mb-6 pin:items-center">
          <div className="pin:flex pin:items-baseline pin:gap-6">
            <h2 className="h-section">Latest in the range</h2>
            <Link href="/products" className="mt-3 pin:mt-0 inline-flex min-h-11 items-center gap-2 text-[17px] text-ink-2 underline underline-offset-4 hover:text-ink">
              See all {PRODUCTS.length} products
            </Link>
          </div>
          <div className="flex gap-2 max-sm:hidden">
            <button type="button" aria-label="Previous products" disabled={at <= 0} onClick={() => go(at / 100 - 0.35)} className={round}>
              <ArrowLeft size={20} strokeWidth={1.75} />
            </button>
            <button type="button" aria-label="Next products" disabled={at >= 100} onClick={() => go(at / 100 + 0.35)} className={round}>
              <ArrowRight size={20} strokeWidth={1.75} />
            </button>
          </div>
        </Reveal>

        {/* The padding lines the first card up with the page while the rest run off the edge. */}
        <ul
          ref={rail}
          onScroll={(e) => setAt(max() > 0 ? Math.min(100, Math.round((e.currentTarget.scrollLeft / max()) * 100)) : 100)}
          className="no-scrollbar flex gap-4 overflow-x-auto pin:overflow-x-hidden px-[max(20px,calc((100%-1384px)/2+20px))] min-[960px]:gap-5 min-[960px]:px-[max(32px,calc((100%-1384px)/2+32px))]"
        >
          {LATEST.map((p, i) => (
            <li key={p.id} className={`w-[68vw] max-w-[300px] flex-none pin:w-[clamp(200px,calc((100svh-380px)*0.8),340px)] pin:max-w-none ${i % 2 ? "pt-10" : "pb-10"}`}>
              <Link href={`/product/${p.id}`} onFocus={(e) => pinned() && e.target.matches(":focus-visible") && go(i / (LATEST.length - 1), true)} className="group block rounded-band">
                <span className="relative block aspect-[4/5] overflow-clip rounded-band bg-card">
                  <Image src={p.image} alt="" fill sizes="340px" style={{ objectPosition: p.position }} className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-105" />
                </span>
                <span className="mt-4 block text-[17px] font-semibold tracking-tight">{p.name}</span>
                <span className="mt-0.5 block text-[15px] text-ink-2">{p.line}</span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="wrap mt-8 pin:mt-4">
          <input
            type="range"
            min={0}
            max={100}
            value={at}
            aria-label="Slide through the products"
            onChange={(e) => go(Number(e.target.value) / 100, true)}
            style={{ "--at": `${at}%` } as React.CSSProperties}
            className="slider-bar"
          />
        </div>
      </div>
    </section>
  );
}
