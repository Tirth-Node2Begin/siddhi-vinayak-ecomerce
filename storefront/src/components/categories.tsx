import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { CATEGORIES } from "@/data/store";

import { Reveal } from "./reveal";
import { SectionHead } from "./section-head";

// Lighting is the tall tile; the other four fill a 2 x 2 beside it.
export function Categories() {
  return (
    <section className="wrap section">
      <SectionHead title="What we supply" />
      <div className="grid grid-cols-2 gap-3 min-[960px]:grid-cols-[1.25fr_1fr_1fr] min-[960px]:gap-4">
        {CATEGORIES.map((c, i) => (
          <Reveal key={c.slug} delay={(i % 3) * 0.08} className={i === 0 ? "col-span-2 min-[960px]:col-span-1 min-[960px]:row-span-2" : ""}>
            <Link
              href={`/products?category=${c.slug}`}
              className={`group relative flex h-full flex-col justify-end overflow-clip rounded-card bg-card min-[960px]:rounded-band ${i === 0 ? "min-h-[320px]" : "min-h-[220px] min-[960px]:min-h-[290px]"}`}
            >
              <Image
                src={c.image}
                alt=""
                fill
                sizes={i === 0 ? "(min-width: 960px) 40vw, 100vw" : "(min-width: 960px) 30vw, 50vw"}
                style={{ objectPosition: c.position }}
                className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-105"
              />
              <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(22_22_22/0.94),rgb(22_22_22/0.5)_38%,rgb(22_22_22/0.05)_70%)]" />
              <span className="relative flex items-end justify-between gap-3 p-4 min-[960px]:p-6">
                <span>
                  <span className={`block font-bold tracking-tight ${i === 0 ? "text-2xl min-[960px]:text-3xl" : "text-lg leading-tight min-[960px]:text-xl"}`}>{c.name}</span>
                  <span className={`mt-1 text-sm text-ink-2 ${i === 0 ? "block" : "hidden sm:block"}`}>{c.blurb}</span>
                </span>
                <span className="grid size-11 flex-none place-items-center rounded-control bg-ink text-page max-sm:hidden">
                  <ArrowRight size={20} strokeWidth={1.75} className="transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </span>
            </Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
