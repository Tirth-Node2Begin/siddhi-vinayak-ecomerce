"use client";

import Image from "next/image";
import Link from "next/link";
import * as m from "motion/react-m";

import { cn } from "@/lib/cn";
import { ArrowNudge } from "@/components/store/ui/button";
import type { CategoryNode } from "@/shared/types/catalog";

const EASE = [0.22, 1, 0.36, 1] as const;

/* The tile rises, its photo settles back from a zoom, then the text follows. */
const tile = {
  hidden: { opacity: 0, y: 56, scale: 0.96 },
  shown: (delay: number) => ({ opacity: 1, y: 0, scale: 1, transition: { duration: 0.8, ease: EASE, delay } }),
};
const photo = {
  hidden: { scale: 1.25 },
  shown: (delay: number) => ({ scale: 1, transition: { duration: 1.4, ease: EASE, delay } }),
};
const text = {
  hidden: { opacity: 0, y: 24 },
  shown: (delay: number) => ({ opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE, delay: delay + 0.25 } }),
};

/** One photo tile. The name link covers the tile; subcategory chips sit above it. */
export function CategoryTile({ category, big, delay }: { category: CategoryNode; big: boolean; delay: number }) {
  return (
    <m.li
      className={cn(big ? "col-span-2 min-h-[380px] md:row-span-2" : "min-h-[220px]")}
      variants={tile}
      custom={delay}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount: 0.2 }}
    >
      <div className="on-dark group/tile relative isolate flex h-full min-h-[inherit] overflow-hidden rounded-band bg-grey-800 text-white">
        {category.image && (
          <m.div variants={photo} custom={delay} className="absolute inset-0 -z-20">
            <Image
              src={category.image.src}
              alt=""
              fill
              sizes={big ? "(min-width: 960px) 50vw, 100vw" : "(min-width: 960px) 25vw, 50vw"}
              // Same grade on every photo, so mixed sources read as one set.
              // Small tiles dim when their chips open, to keep the text readable.
              className={cn(
                "object-cover brightness-[0.78] contrast-[1.08] saturate-[0.8] transition-[scale,filter] duration-[800ms] ease-brand group-hover/tile:scale-[1.06]",
                big
                  ? "group-hover/tile:brightness-95 group-hover/tile:saturate-100"
                  : "md:group-focus-within/tile:brightness-[0.42] md:group-hover/tile:brightness-[0.42]",
              )}
              style={{ objectPosition: category.image.position }}
            />
          </m.div>
        )}
        <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-black/95 via-black/50 via-40% to-transparent to-75%" />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] inset-ring inset-ring-white/12" />
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 bg-red-600 transition-transform duration-500 ease-brand group-focus-within/tile:scale-x-100 group-hover/tile:scale-x-100"
        />

        {big && (
          <span className="absolute top-5 left-5 rounded-chip bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-black md:top-7 md:left-7">
            Most ordered
          </span>
        )}

        <m.div
          variants={text}
          custom={delay}
          className={cn("mt-auto flex w-full items-end justify-between gap-3 p-4", big ? "max-md:p-5 md:p-7" : "md:p-[22px]")}
        >
          <div className="min-w-0">
            <h3
              className={cn(
                "font-extrabold",
                big ? "text-[34px] tracking-[-0.03em] md:text-[48px]" : "text-lg md:text-[23px]",
                "leading-[1.1] md:leading-[1.1]",
              )}
            >
              <Link
                href={`/category/${category.slug}`}
                className="after:absolute after:inset-0 after:rounded-band focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-white"
              >
                {category.name}
              </Link>
            </h3>
            <p className={cn("mt-1.5 font-medium text-grey-200", big ? "text-[15px] md:text-base" : "text-[12.5px] sm:text-[13.5px]")}>
              {category.blurb}
            </p>
            {/* Small tiles open their chips on hover or keyboard focus. */}
            <div
              className={cn(
                "grid",
                !big &&
                  "grid-rows-[0fr] opacity-0 transition-[grid-template-rows,opacity] duration-500 ease-brand group-focus-within/tile:grid-rows-[1fr] group-focus-within/tile:opacity-100 group-hover/tile:grid-rows-[1fr] group-hover/tile:opacity-100 max-md:hidden",
              )}
            >
              <ul className="flex min-h-0 flex-wrap gap-x-2 overflow-hidden pt-1">
                {category.children.slice(0, big ? 3 : 2).map((c) => (
                  <li key={c.slug} className="relative z-10 pt-2">
                    <Link
                      href={`/category/${c.slug}`}
                      className="block rounded-chip border border-white/20 bg-black/45 px-2.5 py-1.5 text-[13px] font-semibold transition-colors duration-200 hover:border-white hover:bg-white hover:text-black focus-visible:-outline-offset-2"
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <span
            aria-hidden
            className={cn(
              "grid flex-none place-items-center rounded-full transition-[background-color,color] duration-300 ease-brand group-hover/tile:bg-red-600 group-hover/tile:text-white max-sm:hidden",
              big ? "size-14 bg-red-600 text-white" : "size-11 bg-white text-black",
            )}
          >
            <ArrowNudge className="size-5 group-hover/tile:translate-x-0.5" />
          </span>
        </m.div>
      </div>
    </m.li>
  );
}
