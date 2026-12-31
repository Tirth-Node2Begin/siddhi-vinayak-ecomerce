"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

import { cn } from "@/lib/cn";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";
import { ArrowNudge, Button } from "@/components/store/ui/button";
import { Icon } from "@/components/store/icons";
import type { HeroSlide } from "@/content/home";

const SLIDE_MS = 3000;
/** Pointer travel before a press counts as a drag, so clicks still work. */
const DRAG_START = 6;
/** Pointer travel that changes the slide on release. */
const DRAG_COMMIT = 60;

function SlideCopy({ slide, index, active }: { slide: HeroSlide; index: number; active: boolean }) {
  const Heading = index === 0 ? "h1" : "h2";
  const enter = (step: number) => ({
    className: cn(
      "transition-[opacity,transform] duration-700 ease-brand",
      active ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0",
    ),
    style: { transitionDelay: active ? `${step * 80}ms` : "0ms" },
  });

  return (
    <div className="page-wrap relative z-[2] flex h-full flex-col justify-center pt-(--header-h) pb-[110px] text-white max-md:min-h-[calc(560px+var(--header-h))] max-md:justify-end max-md:pt-[calc(4rem+var(--header-h))] max-md:pb-28">
      <div {...enter(0)}>
        <span className="eyebrow inline-flex items-center gap-2.5 text-red-100">
          <span aria-hidden className="h-0.5 w-7 bg-red-400" />
          {slide.kicker}
        </span>
      </div>
      <div {...enter(1)}>
        <Heading className="my-5 max-w-[15ch] text-[40px] leading-[1.02] font-extrabold tracking-[-0.035em] md:text-[clamp(44px,5.2vw,76px)]">
          {slide.title}
        </Heading>
      </div>
      <p {...enter(2)} className={cn(enter(2).className, "max-w-[44ch] text-base text-grey-100 md:text-lg")}>
        {slide.text}
      </p>
      <ul {...enter(3)} className={cn(enter(3).className, "mt-6 mb-7 flex flex-wrap gap-x-6 gap-y-2.5 md:mt-7 md:mb-9")}>
        {slide.specs.map((s) => (
          <li
            key={s.text}
            className="inline-flex items-center gap-2 text-sm font-semibold md:text-[15px]"
          >
            <Icon name={s.icon} className="size-5 text-red-400" />
            {s.text}
          </li>
        ))}
      </ul>
      <div {...enter(4)} className={cn(enter(4).className, "flex flex-wrap items-center gap-3")}>
        <Button asChild variant={slide.primary.tone} size="lg" className="on-dark">
          <Link href={slide.primary.href}>
            {slide.primary.label}
            <ArrowNudge />
          </Link>
        </Button>
        {slide.secondary && (
          <Button asChild variant="ghost-inverse" size="lg">
            <Link href={slide.secondary.href}>{slide.secondary.label}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * Full-width photo slider: autoplays, and drags with mouse or finger. Advances
 * when the active progress bar fills, so pausing (drag, keyboard focus, or the
 * pause button) also pauses the timer. Hover does not pause: the hero fills the
 * screen, so the pointer is nearly always over it. No autoplay for
 * reduced-motion users.
 */
export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [{ active, previous }, setPosition] = useState({ active: 0, previous: 0 });
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const reduced = usePrefersReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const dragged = useRef(false);

  const autoplay = !reduced && !stopped;
  const paused = dragging || focused;
  const go = (n: number) =>
    setPosition((p) => {
      const next = (n + slides.length) % slides.length;
      return next === p.active ? p : { active: next, previous: p.active };
    });

  // ponytail: wraps cleanly for 3+ slides; 2 would need a cloned slide.
  const offsetOf = (i: number) => {
    const ahead = (i - active + slides.length) % slides.length;
    return ahead > slides.length / 2 ? ahead - slides.length : ahead;
  };

  const setDrag = (px: number) => track.current?.style.setProperty("--drag", `${px}px`);
  const endDrag = (dx: number) => {
    press.current = null;
    if (!dragging) return;
    setDragging(false);
    setDrag(0);
    if (Math.abs(dx) >= DRAG_COMMIT) go(active + (dx < 0 ? 1 : -1));
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured products and services"
      // Slides up under the see-through header.
      className={cn(
        "on-dark relative -mt-(--header-h) touch-pan-y overflow-hidden bg-grey-950 select-none md:h-[clamp(640px,92svh,860px)]",
        dragging ? "cursor-grabbing" : "cursor-grab",
      )}
      onFocus={(e) => setFocused(e.target.matches(":focus-visible"))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      // Stop the browser's own link/image dragging from taking over.
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        dragged.current = false;
        if (e.isPrimary && e.button === 0) press.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!press.current || !e.isPrimary) return;
        // Button was released outside the window before the drag began.
        if (e.buttons === 0) return endDrag(0);
        const dx = e.clientX - press.current.x;
        if (!dragging) {
          if (Math.abs(dx) < DRAG_START || Math.abs(dx) < Math.abs(e.clientY - press.current.y)) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragged.current = true;
          setDragging(true);
        }
        setDrag(dx);
      }}
      onPointerUp={(e) => {
        if (e.isPrimary) endDrag(press.current ? e.clientX - press.current.x : 0);
      }}
      onPointerCancel={() => endDrag(0)}
      onClickCapture={(e) => {
        // Letting go over a button or link after a drag is not a click.
        if (!dragged.current) return;
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* The track carries the drag; each slide carries its own place in the loop. */}
      <div
        ref={track}
        className={cn(
          "grid h-full translate-x-[var(--drag,0px)] md:block",
          !dragging && "transition-[translate] duration-700 ease-glide",
        )}
      >
        {slides.map((slide, i) => {
          const on = i === active;
          return (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slides.length}: ${slide.label}`}
              aria-hidden={!on}
              inert={!on}
              className={cn(
                // Phones: slides share one grid cell, so the hero keeps the height
                // of the tallest slide and nothing below it jumps.
                "inset-0 overflow-hidden max-md:relative max-md:[grid-area:1/1] md:absolute",
                on && "z-[1]",
                // Only the slides changing places animate; the one looping round jumps.
                (on || i === previous) && "transition-transform duration-700 ease-glide",
              )}
              style={{ transform: `translateX(${offsetOf(i) * 100}%)` }}
            >
              <Image
                src={slide.image.src}
                alt={slide.image.alt}
                fill
                sizes="100vw"
                draggable={false}
                preload={i === 0}
                loading={i === 0 ? undefined : "eager"}
                fetchPriority={i === 0 ? "high" : "low"}
                className={cn(
                  "object-cover contrast-110 saturate-125 transition-transform duration-[4000ms] ease-out",
                  on || reduced ? "scale-100" : "scale-[1.08]",
                )}
                style={{ objectPosition: slide.image.position }}
              />
              {/* Tone the whole photo down, then shade the copy side and the controls. */}
              <span
                aria-hidden
                className="absolute inset-0 bg-[linear-gradient(180deg,rgb(22_22_22/0.3)_0%,rgb(22_22_22/0.9)_65%)] md:bg-[linear-gradient(0deg,rgb(22_22_22/0.92)_0%,rgb(22_22_22/0)_38%),linear-gradient(90deg,rgb(22_22_22/0.94)_0%,rgb(22_22_22/0.72)_36%,rgb(22_22_22/0.12)_74%)]"
              />
              <SlideCopy slide={slide} index={i} active={on} />
            </div>
          );
        })}
      </div>

      <div className="absolute inset-x-0 bottom-6 z-[3] md:bottom-8">
        <div className="page-wrap flex items-center justify-center gap-6 md:gap-10">
          <div className="flex max-w-[640px] flex-1 gap-3 md:gap-5">
            {slides.map((slide, i) => {
              const on = i === active;
              const filled = i < active || (on && !autoplay);
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Show slide ${i + 1}: ${slide.label}`}
                  aria-current={on ? "true" : undefined}
                  className="on-dark group/tab flex-1 py-3 text-center"
                >
                  <span className="relative block h-[3px] overflow-hidden rounded-[2px] bg-white/25 transition-colors group-hover/tab:bg-white/45">
                    <i
                      key={on ? `run-${active}` : `idle-${i}`}
                      className={cn(
                        "absolute inset-0 origin-left bg-white",
                        filled ? "scale-x-100" : "scale-x-0",
                        on && autoplay && "animate-progress",
                      )}
                      style={
                        on && autoplay
                          ? { animationDuration: `${SLIDE_MS}ms`, animationPlayState: paused ? "paused" : "running" }
                          : undefined
                      }
                      onAnimationEnd={on && autoplay ? () => go(active + 1) : undefined}
                    />
                  </span>
                  <span
                    className={cn(
                      "mt-2.5 hidden text-sm font-semibold whitespace-nowrap transition-colors group-hover/tab:text-white md:block",
                      on ? "text-white" : "text-white/65",
                    )}
                  >
                    {slide.label}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-1 rounded-full border border-white/15 bg-grey-950/60 p-1 backdrop-blur-md">
            {!reduced && (
              <button
                type="button"
                onClick={() => setStopped((s) => !s)}
                aria-label={stopped ? "Play slides" : "Pause slides"}
                className="on-dark grid size-11 place-items-center rounded-full text-white transition-colors hover:bg-white/15"
              >
                {stopped ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
              </button>
            )}
            <button
              type="button"
              onClick={() => go(active - 1)}
              aria-label="Previous slide"
              className="on-dark hidden size-11 place-items-center rounded-full text-white transition-colors hover:bg-white/15 md:grid"
            >
              <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => go(active + 1)}
              aria-label="Next slide"
              className="on-dark hidden size-11 place-items-center rounded-full text-white transition-colors hover:bg-white/15 md:grid"
            >
              <ChevronRight className="size-[22px]" strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
