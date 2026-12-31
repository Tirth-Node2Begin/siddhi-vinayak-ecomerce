import Image from "next/image";

import { Reveal } from "./reveal";

const BUYERS = ["Factories and industrial units", "Electrical contractors", "Panel builders", "Electrical shops"];

const FACTS = [
  ["24/7", "Industrial power solutions, day and night"],
  ["11 kV", "Switchyards erected and maintained"],
  ["800 kVA", "Transformers serviced, from 315 kVA up"],
];

export function About() {
  return (
    <section id="about" className="wrap section">
      <Reveal className="grid gap-2 rounded-band bg-card p-2 min-[960px]:grid-cols-2">
        <div className="p-5 pb-8 min-[960px]:p-12">
          <h2 className="h-section max-w-[14ch]">Supplier and contractor under one roof</h2>
          <p className="mt-5 max-w-[48ch] text-[17px] leading-relaxed text-ink-2">
            We are an industrial electrical company in Palsana, Surat. We supply the cable, lights, fans and panels, and our contracting team does the
            switchyard, transformer and earthing work that goes with them.
          </p>
          <h3 className="mt-10 font-semibold">Who we work with</h3>
          <ul className="mt-3 grid sm:grid-cols-2 sm:gap-x-8">
            {BUYERS.map((b) => (
              <li key={b} className="border-t border-line py-3 text-[15px] text-ink-2">
                {b}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative min-h-[280px] overflow-clip rounded-[22px]">
          <Image src="/images/workshop.jpg" alt="Machine workshop with an industrial fan" fill sizes="(min-width: 960px) 50vw, 100vw" className="object-cover" />
        </div>
      </Reveal>

      <dl className="mt-3 grid gap-3 min-[960px]:mt-4 min-[960px]:grid-cols-3 min-[960px]:gap-4">
        {FACTS.map(([big, small], i) => (
          <Reveal key={big} delay={i * 0.08} className="flex flex-col-reverse justify-end rounded-band bg-card p-6 min-[960px]:p-10">
            <dt className="mt-3 text-[15px] text-ink-2">{small}</dt>
            <dd className="text-5xl font-bold tracking-[-0.04em] min-[960px]:text-6xl">{big}</dd>
          </Reveal>
        ))}
      </dl>
    </section>
  );
}
