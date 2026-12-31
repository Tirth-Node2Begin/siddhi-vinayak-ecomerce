import { BRANDS } from "@/data/store";

import { Reveal } from "./reveal";
import { SectionHead } from "./section-head";

/** Names are set in type until the client supplies brand logos. */
export function Brands() {
  return (
    <section id="brands" className="wrap section">
      <SectionHead title="Brands we supply" />
      <Reveal>
        {/* 1px gaps over the line colour draw the hairline grid. */}
        <ul className="grid grid-cols-2 gap-px overflow-clip rounded-band border border-line bg-line md:grid-cols-5">
          {BRANDS.map((b) => (
            <li key={b} className="grid h-24 place-items-center bg-page px-3 text-center text-[17px] font-bold tracking-tight text-ink-2 min-[960px]:h-32 min-[960px]:text-xl">
              {b}
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
