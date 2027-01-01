import Image from "next/image";
import Link from "next/link";

import { SERVICES } from "@/data/store";

import { Reveal } from "./reveal";
import { SectionHead } from "./section-head";

/** The four kinds of site work, each with a link to its part of the Services page. */
export function Services() {
  return (
    <section className="bg-panel">
      <div className="wrap section">
        <SectionHead title="One team for the whole job" />
        <Reveal>
          <ul className="grid gap-3 md:grid-cols-2 min-[960px]:gap-4 xl:grid-cols-4">
            {SERVICES.map((s) => (
              <li key={s.id}>
                <Link href={`/services#${s.id}`} className="group flex h-full items-center gap-4 rounded-card border border-line bg-card p-2 transition-colors hover:border-line-strong xl:flex-col xl:items-stretch xl:gap-0">
                  <span className="relative block size-28 flex-none overflow-clip rounded-[14px] bg-raised xl:aspect-[16/10] xl:size-auto">
                    <Image src={s.image} alt="" fill sizes="(min-width: 1280px) 310px, 112px" style={{ objectPosition: s.position }} className="object-cover" />
                  </span>
                  <span className="block min-w-0 py-1 pr-2 xl:p-4">
                    <b className="block leading-tight tracking-tight underline-offset-4 group-hover:underline xl:text-lg">{s.name}</b>
                    <span className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-ink-2 xl:line-clamp-none">{s.text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
