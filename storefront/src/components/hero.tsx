"use client";

import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { animate, type MotionValue, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, wrap } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { type Product, SERVICES } from "@/data/store";
import { useCatalogue } from "@/lib/catalogue-context";

const cabling = SERVICES.find((s) => s.id === "cabling")!;

type Chip = { name: string; line: string; image: string; position?: string; href: string };
/** The photos and titles are ours. The small card shows the newest product of the category in the CRM; without one the slide is left out. */
type Slide = { tab: string; title: string; link: { href: string; label: string }; image: string; position: string; chip: Chip };
const SLIDES: (Omit<Slide, "chip"> & ({ chip: Chip } | { category: string }))[] = [
  {
    tab: "Switchyards",
    title: "11 kV yards, built by our team",
    link: { href: "/services", label: "See our services" },
    image: "/images/substation.jpg",
    position: "50% 42%",
    chip: { name: cabling.name, line: "Laid, jointed and tested", image: cabling.image, position: cabling.position, href: "/services#cabling" },
  },
  {
    tab: "Panels",
    title: "Panels made to order",
    link: { href: "/products?category=panels-and-distribution", label: "See panels" },
    image: "/images/breakers-test.jpg",
    position: "50% 45%",
    category: "panels-and-distribution",
  },
  {
    tab: "Lighting",
    title: "Lights for roads and yards",
    link: { href: "/products?category=lighting", label: "See lighting" },
    image: "/images/street-dusk.jpg",
    position: "50% 62%",
    category: "lighting",
  },
  {
    tab: "Cables",
    title: "Cable for every load",
    link: { href: "/products?category=wires-and-cables", label: "See wires and cables" },
    image: "/images/reels.jpg",
    position: "50% 60%",
    category: "wires-and-cables",
  },
  {
    tab: "Fans",
    title: "Air for hot sheds",
    link: { href: "/products?category=fans-and-ventilation", label: "See fans" },
    image: "/images/fan-workplace.jpg",
    position: "50% 40%",
    category: "fans-and-ventilation",
  },
];
function slidesFor(products: Product[]): Slide[] {
  return SLIDES.flatMap((s) => {
    if ("chip" in s) return [s];
    const p = products.find((x) => x.category === s.category);
    return p ? [{ ...s, chip: { name: p.name, line: p.line, image: p.image, href: `/product/${p.id}` } }] : [];
  });
}
const GAP = 12;
const SPRING = { type: "spring", stiffness: 210, damping: 30, mass: 0.9 } as const;

export function Hero() {
  const { products } = useCatalogue();
  const slides = slidesFor(products);
  const N = slides.length;
  /** Which slide is in the middle. It moves in fractions while dragging and never wraps, so the deck has no end. */
  const pos = useMotionValue(0);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [dragging, setDragging] = useState(false);
  const still = useReducedMotion();
  const card = useRef<HTMLElement>(null);
  const from = useRef(0);
  const dragged = useRef(false);

  useMotionValueEvent(pos, "change", (v) => setActive(wrap(0, N, Math.round(v))));

  const settle = (to: number) => {
    if (still) pos.set(to);
    else animate(pos, to, SPRING);
  };
  const step = (by: number) => settle(Math.round(pos.get()) + by);
  /** Goes the short way round. */
  const show = (n: number) => step(wrap(-N / 2, N / 2, n - active));

  return (
    <section aria-roledescription="carousel" aria-label="Highlights" className="relative h-svh min-h-[600px] overflow-clip">
      <m.div
        onPanStart={() => {
          pos.stop();
          from.current = pos.get();
          dragged.current = true;
          setDragging(true);
        }}
        onPan={(_, info) => pos.set(from.current - info.offset.x / (card.current!.offsetWidth + GAP))}
        onPanEnd={(_, info) => {
          // Where the throw would carry it. A slow drag needs only a fifth of a card to move on.
          const throwBy = Math.max(-0.6, Math.min(0.6, -info.velocity.x / 900 - Math.sign(info.offset.x) * 0.3));
          settle(Math.round(pos.get() + throwBy));
          setDragging(false);
        }}
        onPointerDown={() => (dragged.current = false)}
        // A drag that ends on a link must not open it.
        onClickCapture={(e) => {
          if (dragged.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={(e) => e.target.matches(":focus-visible") && setHeld(true)}
        onBlur={() => setHeld(false)}
        className={`hero-rise absolute inset-y-3 inset-x-0 touch-pan-y select-none ${dragging ? "cursor-grabbing" : "cursor-grab"}`}
      >
        {slides.map((s, n) => (
          <Card key={s.title} ref={n === 0 ? card : undefined} slide={s} n={n} N={N} pos={pos} here={n === active} onPick={() => show(n)} />
        ))}
      </m.div>

      {/* Lets the pointer through, so a drag can start anywhere on the photo. */}
      <div className="wrap pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-20 pb-44 text-center *:pointer-events-none">
        <h1 className="text-[clamp(min(2.5rem,9.7vw),min(1.1rem+5vw,14svh),7rem)] leading-[1.02] font-bold tracking-[-0.045em] text-balance">Powering industries efficiently</h1>
        <p className="mt-4 max-w-[60ch] text-[17px] leading-relaxed text-pretty min-[960px]:text-xl">Cables, lighting, fans, coolers and panels for factories, contractors and electrical shops.</p>
        <div className="mt-7 flex flex-wrap justify-center gap-2.5 *:pointer-events-auto">
          <Link href="/products" className="btn btn-red">
            See our products
            <ArrowRight size={18} strokeWidth={1.75} />
          </Link>
          <Link href="/contact" className="btn border border-white/25 bg-page/50 backdrop-blur-xl hover:bg-page/75">
            Talk to us
          </Link>
        </div>
      </div>

      {/* The timeline: slides already seen stay filled, the current one fills up while its time runs. */}
      <div className="absolute inset-x-8 bottom-5 flex items-end gap-2 min-[960px]:inset-x-11 min-[960px]:bottom-7 min-[960px]:gap-3">
        {slides.map((s, n) => (
          <button key={s.title} type="button" onClick={() => show(n)} aria-label={s.title} aria-current={n === active} className="group flex h-12 min-w-0 flex-1 flex-col justify-end gap-2.5 pb-3 text-left">
            <span className={`truncate text-[15px] font-semibold transition-colors duration-300 max-sm:hidden ${n === active ? "" : "text-white/65 group-hover:text-white"}`}>{s.tab}</span>
            <span className="block h-1 w-full overflow-clip rounded-full bg-white/25 transition-colors group-hover:bg-white/45">
              {n < active && <span className="block h-full bg-white/75" />}
              {n === active && <span className="slide-timer block h-full rounded-full bg-red-600" style={{ animationPlayState: paused || held || dragging ? "paused" : "running" }} onAnimationEnd={() => step(1)} />}
            </span>
          </button>
        ))}
        <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play slides" : "Pause slides"} className="grid size-11 flex-none place-items-center rounded-full border border-white/20 bg-page/50 backdrop-blur-xl transition-colors hover:bg-page/80 motion-reduce:hidden">
          {paused ? <Play size={15} fill="currentColor" strokeWidth={0} /> : <Pause size={15} fill="currentColor" strokeWidth={0} />}
        </button>
      </div>
    </section>
  );
}

function Card({ ref, slide: s, n, N, pos, here, onPick }: { ref?: React.Ref<HTMLElement>; slide: Slide; n: number; N: number; pos: MotionValue<number>; here: boolean; onPick: () => void }) {
  /** How far this card is from the middle: -1 is the one on the left, 1 the one on the right. */
  const off = useTransform(pos, (v) => wrap(-N / 2, N / 2, n - v));
  const near = useTransform(off, (o) => Math.min(1, Math.abs(o)));
  const x = useTransform(off, (o) => `calc(${o} * (100% + ${GAP}px))`);
  const rotateY = useTransform(off, [-1, 0, 1], [16, 0, -16]);
  // Each side card tilts on the edge next to the middle one, so the gap between them holds at any width.
  const originX = useTransform(off, (o) => (o < 0 ? 1 : 0));
  const scale = useTransform(near, [0, 1], [1, 0.94]);
  const shade = useTransform(near, [0, 1], [0, 0.45]);
  // The photo and the small card move at their own speed, which gives the deck depth.
  const photoX = useTransform(off, [-1, 0, 1], ["7%", "0%", "-7%"]);
  const chipX = useTransform(off, [-1, 0, 1], [-120, 0, 120]);
  const text = useTransform(near, [0, 0.6], [1, 0]);
  const tab = here ? undefined : -1;

  return (
    <m.article
      ref={ref}
      aria-hidden={!here}
      onClick={here ? undefined : onPick}
      style={{ x, rotateY, scale, originX, transformPerspective: 1500 }}
      className="absolute inset-x-3 inset-y-0 overflow-clip rounded-band bg-panel"
    >
      <m.div style={{ x: photoX, scale: 1.16 }} className="absolute inset-0">
        <Image src={s.image} alt="" fill preload={n === 0} draggable={false} sizes="max(116vw, 155vh)" style={{ objectPosition: s.position }} className="object-cover" />
      </m.div>
      <div className="absolute inset-0 bg-[linear-gradient(to_top,rgb(22_22_22/0.92),rgb(22_22_22/0.6)_38%,rgb(22_22_22/0.55)_72%,rgb(22_22_22/0.5))]" />

      <m.div style={{ opacity: text }} className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-5 pb-20 min-[960px]:p-8 min-[960px]:pb-24">
        <div>
          <h2 className="text-xl font-bold tracking-tight min-[960px]:text-2xl">{s.title}</h2>
          <Link href={s.link.href} tabIndex={tab} draggable={false} className="group mt-0.5 inline-flex min-h-11 items-center gap-2 font-semibold">
            {s.link.label}
            <ArrowRight size={18} strokeWidth={2} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
        <m.div style={{ x: chipX }} className="flex-none max-md:hidden">
          <Link href={s.chip.href} tabIndex={tab} draggable={false} className="group flex w-[300px] items-center gap-3.5 rounded-card border border-white/15 bg-page/70 p-2.5 pr-4 backdrop-blur-xl transition-colors hover:border-white/35 hover:bg-page/85">
            <span className="relative size-16 flex-none overflow-clip rounded-control bg-raised">
              <Image src={s.chip.image} alt="" fill sizes="64px" draggable={false} style={{ objectPosition: s.chip.position }} className="object-cover" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block leading-snug font-bold tracking-tight">{s.chip.name}</span>
              <span className="mt-0.5 block text-sm text-ink-2">{s.chip.line}</span>
            </span>
            <ArrowUpRight size={18} strokeWidth={2} className="flex-none text-ink-2 transition-[color,translate] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink" />
          </Link>
        </m.div>
      </m.div>
      <m.span aria-hidden style={{ opacity: shade }} className="pointer-events-none absolute inset-0 bg-page" />
    </m.article>
  );
}
