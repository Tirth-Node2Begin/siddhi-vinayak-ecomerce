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

const SLIDE_MS = 7000;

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
    <div className="page-wrap relative z-[2] flex h-full flex-col justify-center pb-[84px] text-white max-md:min-h-[560px] max-md:justify-end max-md:pt-16 max-md:pb-24">
      <div {...enter(0)}>
        <span className="eyebrow inline-flex items-center gap-2.5 text-red-100">
          <span aria-hidden className="h-0.5 w-7 bg-red-400" />
          {slide.kicker}
        </span>
      </div>
      <div {...enter(1)}>
        <Heading className="my-[18px] max-w-[15ch] text-[36px] leading-[1.04] font-extrabold md:text-[clamp(38px,4.6vw,64px)]">
          {slide.title}
        </Heading>
      </div>
      <p {...enter(2)} className={cn(enter(2).className, "max-w-[44ch] text-base text-grey-100 md:text-lg")}>
        {slide.text}
      </p>
      <ul {...enter(3)} className={cn(enter(3).className, "mt-[18px] mb-[22px] flex flex-wrap gap-2.5 md:mt-[26px] md:mb-[30px]")}>
        {slide.specs.map((s) => (
          <li
            key={s.text}
            className="inline-flex h-10 items-center gap-2 rounded-tag border border-white/20 bg-white/10 px-3.5 text-sm font-semibold"
          >
            <Icon name={s.icon} className="size-[18px] text-red-100" />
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
 * Full-width photo slider. Advances when the active progress bar fills, so
 * pausing (hover, focus, or the pause button) also pauses the timer. No
 * autoplay for reduced-motion users.
 */
export function HeroSlider({ slides }: { slides: HeroSlide[] }) {
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const reduced = usePrefersReducedMotion();
  const touchX = useRef<number | null>(null);

  const autoplay = !reduced && !stopped;
  const paused = hovered || focused;
  const go = (n: number) => setActive((n + slides.length) % slides.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured products and services"
      className="relative grid overflow-hidden bg-grey-950 md:block md:h-[clamp(600px,80vh,720px)]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        const end = e.changedTouches[0]?.clientX;
        touchX.current = null;
        if (start === null || end === undefined || Math.abs(end - start) < 50) return;
        go(active + (end < start ? 1 : -1));
      }}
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
              "inset-0 transition-opacity duration-1000 ease-brand max-md:relative max-md:[grid-area:1/1] md:absolute",
              on ? "z-[1] opacity-100" : "opacity-0",
            )}
          >
            <Image
              src={slide.image.src}
              alt={slide.image.alt}
              fill
              sizes="100vw"
              preload={i === 0}
              fetchPriority={i === 0 ? "high" : "low"}
              className={cn("object-cover", on && !reduced ? "animate-ken-burns" : "scale-100")}
              style={{ objectPosition: slide.image.position }}
            />
            <span
              aria-hidden
              className="absolute inset-0 bg-[linear-gradient(180deg,rgb(22_22_22/0.35)_0%,rgb(22_22_22/0.86)_70%)] md:bg-[linear-gradient(90deg,rgb(22_22_22/0.86)_0%,rgb(22_22_22/0.6)_38%,rgb(22_22_22/0)_70%)]"
            />
            <SlideCopy slide={slide} index={i} active={on} />
          </div>
        );
      })}

      <div className="absolute inset-x-0 bottom-[30px] z-[3]">
        <div className="page-wrap flex items-center justify-between gap-5">
          <div className="flex max-w-[420px] flex-1 gap-2.5">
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
                  className="on-dark flex-1 py-1.5 text-left"
                >
                  <span className="relative block h-1 overflow-hidden rounded-[2px] bg-white/30">
                    <i
                      key={on ? `run-${active}` : `idle-${i}`}
                      className={cn(
                        "absolute inset-0 origin-left bg-white",
                        filled ? "scale-x-100" : "scale-x-0",
                        on && autoplay && "animate-progress",
                      )}
                      style={
                        on && autoplay
                          ? ({ "--progress-duration": `${SLIDE_MS}ms`, animationPlayState: paused ? "paused" : "running" } as React.CSSProperties)
                          : undefined
                      }
                      onAnimationEnd={on && autoplay ? () => go(active + 1) : undefined}
                    />
                  </span>
                  <span className="mt-2 hidden text-[12.5px] font-semibold whitespace-nowrap text-grey-200 md:block">{slide.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-2.5">
            {!reduced && (
              <button
                type="button"
                onClick={() => setStopped((s) => !s)}
                aria-label={stopped ? "Play slides" : "Pause slides"}
                className="on-dark grid size-11 place-items-center rounded-full text-white shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.45)] transition-colors hover:bg-white/10 md:size-12"
              >
                {stopped ? <Play className="size-[18px]" aria-hidden /> : <Pause className="size-[18px]" aria-hidden />}
              </button>
            )}
            <button
              type="button"
              onClick={() => go(active - 1)}
              aria-label="Previous slide"
              className="on-dark hidden size-12 place-items-center rounded-full text-white shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.45)] transition-colors hover:bg-white/10 md:grid"
            >
              <ChevronLeft className="size-[22px]" strokeWidth={1.75} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => go(active + 1)}
              aria-label="Next slide"
              className="on-dark hidden size-12 place-items-center rounded-full text-white shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.45)] transition-colors hover:bg-white/10 md:grid"
            >
              <ChevronRight className="size-[22px]" strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
