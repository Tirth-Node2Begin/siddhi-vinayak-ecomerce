import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { SERVICES } from "@/data/store";

export const metadata: Metadata = {
  title: "Services",
  description: "Switchyard, transformer, panel, cabling, earthing and street-light work for factories and industrial units around Surat.",
};

export default function ServicesPage() {
  return (
    <div className="wrap pt-28 pb-16 min-[960px]:pt-32 min-[960px]:pb-24">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-12 gap-y-4">
        <h1 className="text-[clamp(2.5rem,1.4rem+3.4vw,4.5rem)] leading-none font-bold tracking-[-0.045em] text-balance">Electrical work, done on site</h1>
        <p className="max-w-[30ch] text-[17px] text-ink-2">Contract work for factories and industrial units around Palsana and Surat.</p>
      </header>

      <ul className="grid gap-x-4 gap-y-10 min-[640px]:grid-cols-2 min-[1200px]:grid-cols-4">
        {SERVICES.map((s, i) => (
          <li key={s.id} id={s.id}>
            <div className="relative aspect-[16/10] overflow-clip rounded-band bg-raised min-[1200px]:aspect-[4/3]">
              <Image src={s.image} alt="" fill preload={i === 0} sizes="(min-width: 1200px) 320px, (min-width: 640px) 50vw, 100vw" style={{ objectPosition: s.position }} className="object-cover" />
            </div>
            <h2 className="mt-5 text-xl font-bold tracking-tight">{s.name}</h2>
            <p className="mt-2 max-w-[46ch] leading-relaxed text-ink-2">{s.text}</p>
          </li>
        ))}
      </ul>

      {/* The example package in docs/info.md 1.1, without its price. */}
      <section aria-labelledby="package-title" className="mt-14 flex flex-wrap items-center justify-between gap-x-12 gap-y-6 rounded-band bg-raised p-6 min-[960px]:p-10">
        <div>
          <h2 id="package-title" className="text-2xl font-bold tracking-tight min-[960px]:text-3xl">Transformer service, as one package</h2>
          <p className="mt-3 max-w-[62ch] text-[17px] leading-relaxed text-ink-2">Oil filtration for 315–800 kVA transformers, testing of 9 earthing pits, and VCB and ACB servicing.</p>
        </div>
        <Link href="/contact" className="btn btn-red">
          Ask about this package
        </Link>
      </section>
    </div>
  );
}
