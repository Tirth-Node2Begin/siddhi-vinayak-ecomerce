"use client";

import Image from "next/image";
import Link from "next/link";

import { useCatalogue } from "@/lib/catalogue-context";

import { Reveal } from "./reveal";
import { SectionHead } from "./section-head";

/** One row of low tiles on desktop. Two per row on phones, where the first is wide when their number is odd. */
export function Categories() {
  const { categories } = useCatalogue();
  if (!categories.length) return null;
  const wide = (i: number) => i === 0 && categories.length % 2 === 1;
  return (
    <section className="wrap section">
      <SectionHead title="What we supply" />
      <Reveal>
        <ul className="grid grid-cols-2 gap-3 min-[960px]:grid-cols-[repeat(auto-fit,minmax(160px,1fr))] min-[960px]:gap-4">
          {categories.map((c, i) => (
            <li key={c.slug} className={wide(i) ? "max-[959px]:col-span-2" : ""}>
              <Link href={`/products?category=${c.slug}`} className="group on-red relative flex h-32 flex-col justify-end overflow-clip rounded-card bg-red-900 min-[960px]:h-44">
                <Image
                  src={c.image}
                  alt=""
                  fill
                  sizes={`(min-width: 1384px) ${Math.round(1336 / categories.length - 16)}px, (min-width: 960px) ${Math.round(100 / categories.length)}vw, ${wide(i) ? "calc(100vw - 40px)" : "calc(50vw - 26px)"}`}
                  className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-105"
                />
                <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(59_9_9/0.94),rgb(59_9_9/0.72)_45%,rgb(59_9_9/0.05)_90%)]" />
                <span className="relative p-4">
                  <span className="block leading-tight font-bold tracking-tight min-[960px]:text-lg">{c.name}</span>
                  <span className="mt-1 line-clamp-2 text-[13px] text-ink-2 max-[959px]:hidden">{c.blurb}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
