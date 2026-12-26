import Link from "next/link";

import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/store/home/section-heading";
import type { BrandSummary } from "@/shared/types/catalog";

/** Brand names as type until the client sends logo files (info.md Q11). */
export function BrandGrid({ brands }: { brands: BrandSummary[] }) {
  if (brands.length === 0) return null;
  return (
    <section id="brands" aria-labelledby="brands-title" className="pt-[60px] pb-14 md:pt-[76px] md:pb-16">
      <div className="page-wrap">
        <Reveal>
          <SectionHeading id="brands-title" eyebrow="Brands we stock" title="Trusted names, genuine stock" />
        </Reveal>
        <Reveal>
          <ul className="grid grid-cols-3 overflow-hidden rounded-card border border-border-soft md:grid-cols-5 [&>li]:-mr-px [&>li]:-mb-px">
            {brands.map((b) => (
              <li key={b.slug} className="border-r border-b border-border-soft">
                <Link
                  href={`/brand/${b.slug}`}
                  className="grid h-[76px] place-items-center px-2 text-center text-base font-extrabold tracking-[-0.01em] text-grey-500 transition-colors duration-300 hover:bg-grey-25 hover:text-grey-900 md:h-[92px] md:text-[19px]"
                >
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
