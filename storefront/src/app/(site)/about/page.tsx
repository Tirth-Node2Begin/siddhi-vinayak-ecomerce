import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Reveal } from "@/components/reveal";

export const metadata: Metadata = {
  title: "About us",
  description: "Industrial electrical supplier and contractor in Palsana, Surat: who we are and who we work with.",
};

const SIDES = [
  { href: "/products", title: "We supply", text: "Cable, lights, fans, coolers and panels.", image: "/images/reels.jpg", position: "50% 60%" },
  { href: "/services", title: "We install", text: "Switchyards, transformers, panels, cabling and earthing.", image: "/images/substation.jpg", position: "30% 50%" },
];

const BUYERS = [
  ["Factories and industrial units", "Power equipment and the team to fit it"],
  ["Electrical contractors", "Cable, lighting and panels for their sites"],
  ["Panel builders", "Panel wire and parts"],
  ["Electrical shops", "Goods for their counters"],
];

const FACTS = [
  ["24/7", "Industrial power solutions, day and night"],
  ["11 kV", "Switchyards erected and maintained"],
  ["800 kVA", "Transformers serviced, from 315 kVA up"],
];

export default function AboutPage() {
  return (
    <>
      <div className="wrap pt-32 min-[960px]:pt-48">
        <h1 className="max-w-[15ch] text-[clamp(2.5rem,1.4rem+5vw,6rem)] leading-[0.98] font-bold tracking-[-0.05em]">An electrical company from Palsana</h1>
        <p className="mt-8 ml-auto max-w-[44ch] text-lg leading-relaxed text-ink-2 min-[960px]:text-xl">
          Siddhi Vinayak Power Solutions sells industrial electrical products and does the contract work behind them, so a factory can get both from one
          company.
        </p>
      </div>

      <section aria-label="What we do" className="wrap mt-14 grid gap-3 md:grid-cols-2 min-[960px]:mt-24 min-[960px]:gap-4">
        {SIDES.map((s, i) => (
          <Reveal key={s.href} delay={i * 0.1} className={i ? "min-[960px]:pt-24" : ""}>
            <Link href={s.href} className="group on-red relative flex aspect-[4/5] max-h-[680px] w-full flex-col justify-end overflow-clip rounded-band bg-red-900">
              <Image src={s.image} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" style={{ objectPosition: s.position }} className="object-cover transition-[scale] duration-1000 ease-out-soft group-hover:scale-105" />
              <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(59_9_9/0.95),rgb(59_9_9/0.4)_45%,transparent_75%)]" />
              <span className="relative flex items-end justify-between gap-4 p-6 min-[960px]:p-10">
                <span>
                  <b className="block text-4xl tracking-[-0.04em] min-[960px]:text-6xl">{s.title}</b>
                  <span className="mt-3 block max-w-[30ch] text-[17px] text-ink-2">{s.text}</span>
                </span>
                <span className="grid size-14 flex-none place-items-center rounded-full bg-ink text-page transition-transform duration-500 ease-out-soft group-hover:rotate-45">
                  <ArrowUpRight size={24} strokeWidth={1.75} />
                </span>
              </span>
            </Link>
          </Reveal>
        ))}
      </section>

      <dl className="wrap mt-3 grid gap-3 md:grid-cols-3 min-[960px]:mt-4 min-[960px]:gap-4">
        {FACTS.map(([big, small], i) => (
          <Reveal key={big} delay={i * 0.08} className="flex flex-col-reverse justify-end rounded-band bg-raised p-6 min-[960px]:p-10">
            <dt className="mt-3 text-[15px] text-ink-2">{small}</dt>
            <dd className="text-5xl font-bold text-red-600 tracking-[-0.04em] min-[960px]:text-6xl">{big}</dd>
          </Reveal>
        ))}
      </dl>

      <section aria-labelledby="buyers-title" className="wrap py-20 min-[960px]:py-32">
        <h2 id="buyers-title" className="text-lg text-ink-2">Who comes to us, and for what</h2>
        <dl className="mt-6">
          {BUYERS.map(([who, what]) => (
            <Reveal key={who} className="group grid gap-1 border-t border-line py-6 md:grid-cols-[1.4fr_1fr] md:items-baseline min-[960px]:py-8">
              <dt className="text-[clamp(1.5rem,1rem+2vw,2.75rem)] leading-tight font-bold tracking-[-0.035em]">{who}</dt>
              <dd className="text-[17px] text-ink-2">{what}</dd>
            </Reveal>
          ))}
        </dl>
      </section>

      <section aria-labelledby="own-title" className="bg-panel">
        <div className="wrap grid items-center gap-10 py-16 min-[960px]:grid-cols-[1fr_1.2fr] min-[960px]:gap-20 min-[960px]:py-28">
          <Reveal>
            <h2 id="own-title" className="h-section">One product carries our own name</h2>
            <p className="mt-5 max-w-[44ch] text-[17px] leading-relaxed text-ink-2">
              The Siddhi Vinayak industrial air cooler throws air a long way and sits on caster wheels, so it can be rolled to where people are working.
            </p>
            <Link href="/products?category=cooling" className="btn btn-red mt-8">
              See the air cooler
            </Link>
          </Reveal>
          <Reveal className="relative aspect-[4/3] overflow-clip rounded-band">
            <Image src="/images/warehouse-b.jpg" alt="Large factory floor" fill sizes="(min-width: 960px) 55vw, 100vw" className="object-cover" />
          </Reveal>
        </div>
      </section>
    </>
  );
}
