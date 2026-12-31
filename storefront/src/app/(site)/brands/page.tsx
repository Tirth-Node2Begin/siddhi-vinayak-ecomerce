import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Reveal } from "@/components/reveal";
import { BRANDS, PRODUCTS } from "@/data/store";

export const metadata: Metadata = {
  title: "Brands",
  description: "The electrical brands we supply to factories, contractors and shops around Surat.",
};

/** Brands with a product on this site link to it. The rest are listed by name only. */
const LISTED = [...new Set(PRODUCTS.flatMap((p) => p.brand ?? []))].map((brand) => ({ brand, products: PRODUCTS.filter((p) => p.brand === brand) }));
const OTHERS = BRANDS.filter((b) => !LISTED.some((l) => l.brand === b));

export default function BrandsPage() {
  return (
    <div className="wrap pt-32 pb-20 min-[960px]:pt-48 min-[960px]:pb-32">
      <h1 className="max-w-[10ch] text-[clamp(2.5rem,1.4rem+5vw,6rem)] leading-[0.98] font-bold tracking-[-0.05em]">Names you already trust</h1>

      <section aria-label="Brands with products on this site" className="mt-14 min-[960px]:mt-24">
        <ul>
          {LISTED.map(({ brand, products }) => (
            <li key={brand}>
              <Reveal>
                <Link href={`/products?brand=${encodeURIComponent(brand)}`} className="group grid grid-cols-[88px_1fr_auto] items-center gap-5 border-t border-line py-5 md:grid-cols-[180px_1.2fr_1fr_auto] md:gap-10">
                  <span className="relative block aspect-[4/3] overflow-clip rounded-card">
                    <Image src={products[0]!.image} alt="" fill sizes="180px" style={{ objectPosition: products[0]!.position }} className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-110" />
                  </span>
                  <span className="text-[clamp(1.5rem,1rem+2.2vw,3rem)] leading-none font-bold tracking-[-0.04em] transition-transform duration-500 ease-out-soft md:group-hover:translate-x-3">{brand}</span>
                  <span className="text-ink-2 max-md:hidden">{products.map((p) => p.name).join(", ")}</span>
                  <span className="grid size-12 place-items-center rounded-full border border-line-strong transition-colors group-hover:border-ink group-hover:bg-ink group-hover:text-page">
                    <ArrowRight size={20} strokeWidth={1.75} />
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="others-title" className="mt-16 rounded-band bg-card p-6 min-[960px]:mt-24 min-[960px]:p-14">
        <h2 id="others-title" className="text-lg text-ink-2">We also supply</h2>
        <p className="mt-6 text-[clamp(1.5rem,1rem+2.4vw,3.25rem)] leading-[1.25] font-bold tracking-[-0.035em]">{OTHERS.join(", ")}</p>
      </section>
    </div>
  );
}
