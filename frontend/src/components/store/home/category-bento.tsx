import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/cn";
import { ArrowNudge } from "@/components/store/ui/button";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/store/home/section-heading";
import type { CategoryNode } from "@/shared/types/catalog";

/** Shop-by-category grid: the first category is the large tile. */
export function CategoryBento({ categories }: { categories: CategoryNode[] }) {
  const [lead, ...rest] = categories;
  if (!lead) return null;
  const tiles = [lead, ...rest.slice(0, 4)];

  return (
    <section aria-labelledby="cat-title" className="py-[60px] md:py-[84px]">
      <div className="page-wrap">
        <Reveal>
          <SectionHeading
            id="cat-title"
            eyebrow="Shop by category"
            title="Everything for your plant, in one place"
            more={{ href: "/products", label: "All products" }}
          />
        </Reveal>
        <Reveal>
          <ul className="grid grid-cols-2 gap-[14px] md:grid-cols-4 md:grid-rows-[280px_280px] md:gap-[18px]">
            {tiles.map((cat, i) => {
              const big = i === 0;
              return (
                <li key={cat.slug} className={cn(big ? "col-span-2 min-h-[300px] md:row-span-2" : "min-h-[200px]")}>
                  <Link
                    href={`/category/${cat.slug}`}
                    className="group/tile relative isolate flex h-full min-h-[inherit] overflow-hidden rounded-card text-white"
                  >
                    {cat.image && (
                      <Image
                        src={cat.image.src}
                        alt=""
                        fill
                        sizes={big ? "(min-width: 960px) 50vw, 100vw" : "(min-width: 960px) 25vw, 50vw"}
                        className="-z-20 object-cover transition-transform duration-[800ms] ease-brand group-hover/tile:scale-[1.06]"
                        style={{ objectPosition: cat.image.position }}
                      />
                    )}
                    <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-b from-transparent from-35% to-black/80" />
                    {big && (
                      <span className="absolute top-[18px] left-[18px] rounded-chip bg-white px-2.5 py-1.5 text-[12.5px] font-bold text-grey-900">
                        Most ordered
                      </span>
                    )}
                    <span className="mt-auto flex w-full items-end justify-between gap-3 p-5 md:px-[22px]">
                      <span>
                        <b className={cn("block font-extrabold tracking-[-0.02em]", big ? "text-[28px] md:text-[32px]" : "text-lg md:text-[22px]")}>
                          {cat.name}
                        </b>
                        <small className="mt-1 block text-[13.5px] font-medium text-grey-100 max-sm:text-[12.5px]">{cat.blurb}</small>
                        {big && (
                          <span className="mt-3 flex flex-wrap gap-2">
                            {cat.children.slice(0, 3).map((c) => (
                              <span key={c.slug} className="rounded-chip border border-white/20 bg-white/15 px-2.5 py-1.5 text-[13px] font-semibold">
                                {c.name}
                              </span>
                            ))}
                          </span>
                        )}
                      </span>
                      <span
                        aria-hidden
                        className="grid size-11 flex-none -translate-x-1.5 place-items-center rounded-full bg-white text-grey-900 opacity-90 transition-[transform,background-color,color] duration-300 ease-brand group-hover/tile:translate-x-0 group-hover/tile:bg-red-600 group-hover/tile:text-white max-sm:hidden"
                      >
                        <ArrowNudge className="size-5" />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
