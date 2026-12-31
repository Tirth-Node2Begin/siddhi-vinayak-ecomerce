"use client";

import { type MotionValue, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { type Service, SERVICES } from "@/data/store";

const N = SERVICES.length;
const TITLE = "One team for the whole job";

/**
 * Desktop: the section stays put while you scroll. A red line runs from job to job. The job it reaches lights up, and its photo wipes in.
 * Phone, a very short window, or reduced motion: the same four jobs as cards that stack over each other.
 */
export function PowerLine() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (p) => setActive(Math.min(N - 1, Math.floor(p * N))));

  return (
    <>
      <section ref={ref} aria-label={TITLE} className="relative hidden h-[420vh] bg-panel pin:block">
        <div className="sticky top-0 flex h-svh items-center">
          <div className="wrap grid grid-cols-[1.2fr_1fr] gap-12 pt-20 *:h-[min(calc(100svh-136px),700px)] xl:grid-cols-[1fr_1.1fr] xl:gap-20">
            <div>
              <h2 className="h-section max-w-[13ch] short:max-w-none short:text-[2rem]">{TITLE}</h2>
              <ol className="mt-7 short:mt-4">
                {SERVICES.map((s, i) => (
                  <Stop key={s.id} service={s} i={i} active={active} progress={scrollYProgress} />
                ))}
              </ol>
            </div>
            <div className="relative overflow-clip rounded-band bg-card">
              {SERVICES.map((s, i) => (
                <Photo key={s.id} service={s} i={i} progress={scrollYProgress} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-label={TITLE} className="wrap section pin:hidden">
        <h2 className="h-section mb-8 max-w-[13ch]">{TITLE}</h2>
        <ol className="grid gap-4">
          {SERVICES.map((s, i) => (
            <li key={s.id} style={{ top: 100 + i * 14 }} className="motion-safe:sticky">
              <Link href={`/services#${s.id}`} className="block overflow-clip rounded-band border border-line bg-card">
                <span className="relative block h-[240px]">
                  <Image src={s.image} alt="" fill sizes="100vw" style={{ objectPosition: s.position }} className="object-cover" />
                </span>
                <span className="block p-6">
                  <b className="block text-xl tracking-tight">{s.name}</b>
                  <span className="mt-2 block min-h-[5.5em] leading-relaxed text-ink-2">{s.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function Stop({ service: s, i, active, progress }: { service: Service; i: number; active: number; progress: MotionValue<number> }) {
  const on = i === active;
  /** How far the red line has run from this stop to the next. */
  const run = useTransform(progress, [i / N, (i + 1) / N], [0, 1]);

  return (
    <li aria-current={on ? "step" : undefined} className="relative pb-5 pl-16 short:pb-2">
      {i < N - 1 && (
        <span aria-hidden className="absolute top-[50px] -bottom-1.5 left-[21px] w-0.5 bg-line">
          <m.span style={{ scaleY: run }} className="block h-full origin-top bg-red-600" />
        </span>
      )}
      <span aria-hidden className={`absolute top-1.5 left-0 grid size-11 place-items-center rounded-full border transition-colors duration-500 ${on ? "border-red-600 bg-red-600 text-white" : i < active ? "border-red-600 text-ink" : "border-line text-ink-3"}`}>
        <s.icon size={19} strokeWidth={1.75} />
      </span>

      <Link href={`/services#${s.id}`} className="group block pt-3">
        <h3 className="text-xl font-bold tracking-tight underline-offset-4 group-hover:underline xl:text-2xl">{s.name}</h3>
        <p className="mt-1 max-w-[46ch] text-[15px] leading-normal text-ink-2 short:text-sm">{s.text}</p>
      </Link>
    </li>
  );
}

function Photo({ service, i, progress }: { service: Service; i: number; progress: MotionValue<number> }) {
  const range = [(i - 0.45) / N, i / N];
  const clipPath = useTransform(progress, range, ["inset(100% 0% 0% 0%)", "inset(0% 0% 0% 0%)"]);
  const scale = useTransform(progress, [(i - 0.45) / N, (i + 1) / N], [1.18, 1]);
  return (
    <m.div style={i ? { clipPath } : undefined} className="absolute inset-0">
      <m.div style={{ scale }} className="absolute inset-0">
        <Image src={service.image} alt="" fill sizes="50vw" style={{ objectPosition: service.position }} className="object-cover" />
      </m.div>
    </m.div>
  );
}
