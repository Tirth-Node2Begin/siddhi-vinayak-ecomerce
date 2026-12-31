"use client";

import { type MotionValue, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import { useRef } from "react";

// A path is a photo that opens inside the sentence; everything else is a word.
const PARTS = "We supply the cable, /images/reels.jpg the lights /images/street-road.jpg and the panels. /images/panel-a.jpg Then our own team comes and fits them.".split(" ");

/** The sentence lights up word by word, driven by the scroll position. */
export function ScrollStatement() {
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "end 0.45"] });

  return (
    <section className="wrap py-20 min-[960px]:py-36">
      <p ref={ref} className="max-w-[1180px] text-[clamp(2rem,1rem+4.4vw,4.75rem)] leading-[1.14] font-bold tracking-[-0.04em]">
        {PARTS.map((part, i) => (
          <Part key={i} part={part} progress={scrollYProgress} range={[i / PARTS.length, (i + 1.5) / PARTS.length]} />
        ))}
      </p>
    </section>
  );
}

function Part({ part, progress, range }: { part: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  const clipPath = useTransform(progress, range, ["inset(0 50% 0 50% round 99px)", "inset(0 0% 0 0% round 99px)"]);
  if (!part.startsWith("/")) {
    return (
      <>
        <m.span style={{ opacity }} className="motion-reduce:opacity-100!">
          {part}
        </m.span>{" "}
      </>
    );
  }
  return (
    <>
      <m.span style={{ clipPath }} className="relative inline-block h-[0.78em] w-[1.75em] align-[-0.06em] motion-reduce:[clip-path:inset(0_round_99px)]!">
        <Image src={part} alt="" fill sizes="160px" className="object-cover" />
      </m.span>{" "}
    </>
  );
}
