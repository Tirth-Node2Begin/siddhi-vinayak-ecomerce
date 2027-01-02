"use client";

import { ArrowRight, ArrowUpRight, Sparkles, TrendingUp } from "lucide-react";
import Link from "next/link";

import { cheapest, type HeroPick, isSoldOut } from "@/data/store";
import { useCatalogue } from "@/lib/catalogue-context";

import { Stock, rupees } from "./price";
import { Photo } from "./product-card";
import { ProductLink } from "./product-link";

const REASONS: Record<HeroPick["reason"], string> = {
  NEWEST: "New in",
  BEST_SELLER_DAY: "Best seller of the day",
  BEST_SELLER_WEEK: "Best seller of the week",
  BEST_SELLER_MONTH: "Best seller of the month",
  BEST_SELLER: "Our best seller",
};
/** Where the three notes stand beside the photo, from 1180 px. The line of each one ends on the photo. */
const NOTES = ["min-[1180px]:top-[13%]", "min-[1180px]:top-[39%]", "min-[1180px]:top-[65%]"];

/**
 * The top of the home page: one product on red, and the two ways to start.
 * Which product it is comes from the CRM: Settings, Website. Without any product only the words are left.
 * Until the catalogue is there, the product's place is kept free, so nothing jumps.
 */
export function Hero() {
  const { hero, products, categories, ready } = useCatalogue();
  const p = hero && products.find((x) => x.id === hero.slug);
  const category = p && categories.find((c) => c.slug === p.category);
  return (
    <div className="p-3">
      <section aria-label="Introduction" className="grid overflow-clip rounded-band bg-raised min-[768px]:min-h-[clamp(520px,100svh-150px,640px)] min-[1180px]:min-h-[clamp(520px,100svh-150px,720px)] min-[768px]:grid-cols-2">
        <div className="flex flex-col justify-center px-5 pt-24 pb-6 min-[768px]:pt-28 min-[768px]:pb-12 min-[768px]:pl-[max(28px,calc(50vw-672px))] short:min-[768px]:pb-6">
          {!ready && <span className="h-11" />}
          {p && (
            <ProductLink slug={p.id} className="group flex min-h-11 items-center gap-2.5 self-start text-[15px] font-semibold">
              <span className="grid size-8 flex-none place-items-center rounded-chip bg-red-600 text-white">{hero.reason === "NEWEST" ? <Sparkles size={17} aria-hidden /> : <TrendingUp size={17} aria-hidden />}</span>
              <span className="leading-snug">
                <span className="text-red-600">{REASONS[hero.reason]}</span>
                <span aria-hidden> · </span>
                <span className="underline-offset-4 group-hover:underline">{p.name}</span>
              </span>
            </ProductLink>
          )}
          <h1 className="mt-4 text-[clamp(2rem,1.05rem+4.4vw,5rem)] leading-none font-bold tracking-[-0.05em] text-balance short:min-[768px]:text-[clamp(2.5rem,4.4vw,3.75rem)]">
            Powering industries <span className="block text-red-600">efficiently.</span>
          </h1>
          <p className={`mt-5 line-clamp-3 max-w-[46ch] text-[17px] leading-relaxed text-ink-2 ${ready ? "" : "invisible"}`}>{p?.text || "Cable, lights, fans and panels for factories, contractors and shops, and the site work around them."}</p>
          <div className="mt-7 flex flex-wrap items-center gap-2.5">
            {p ? <Buy product={p} /> : <Link href="/products" className={`btn btn-red ${ready ? "" : "invisible"}`}>Browse products</Link>}
            <Link href="/contact?for=site" className="btn border border-line-strong hover:bg-card">
              Request a site quote
              <ArrowRight size={18} strokeWidth={1.75} />
            </Link>
          </div>
          {p && !p.quote && (
            <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14.5px] text-ink-2">
              <Stock product={p} variant={cheapest(p).variant} any={p.variants.length > 1} />
              {p.tax}
            </p>
          )}
        </div>

        {!ready && (
          <div aria-hidden className="relative flex flex-col items-center justify-center bg-red-600 px-5 pt-6 pb-5 min-[768px]:rounded-l-band min-[768px]:px-6 min-[768px]:pt-28 min-[768px]:pb-10 min-[1180px]:items-start min-[1180px]:pl-[8%]">
            <span className="absolute inset-x-0 bottom-0 h-[30%] bg-red-700" />
            <div className="relative aspect-square w-full max-w-[240px] rounded-band bg-white/90 min-[768px]:max-w-[min(400px,100svh-320px)] min-[1180px]:max-w-[min(440px,100svh-320px,62%)]" />
          </div>
        )}
        {p && (
          <div className="relative flex flex-col items-center justify-center bg-red-600 px-5 pt-6 pb-5 min-[768px]:rounded-l-band min-[768px]:px-6 min-[768px]:pt-28 min-[768px]:pb-10 min-[1180px]:items-start min-[1180px]:pl-[8%]">
            {/* The floor the product stands on. */}
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-[30%] bg-red-700" />
            <div className="relative w-full min-w-[260px] min-[768px]:max-w-[min(400px,100svh-320px)] min-[1180px]:max-w-[min(440px,100svh-320px,62%)]">
              <div className="relative mx-auto aspect-square overflow-clip rounded-band border-[6px] border-white bg-card shadow-pop max-[767px]:max-w-[240px]">
                <Photo src={p.image} sizes="(min-width: 1180px) 440px, (min-width: 768px) 400px, 240px" preload />
              </div>
              {category && (
                <Link href={`/products?category=${category.slug}`} className="group relative mx-3 -mt-9 flex items-center gap-3 rounded-card bg-card py-3 pr-4 pl-5 shadow-pop max-[767px]:hidden min-[1180px]:mr-0 min-[1180px]:-ml-6 min-[1180px]:w-[88%]">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate tracking-tight">More in {category.name}</b>
                    {category.blurb && <span className="block truncate text-sm text-ink-2">{category.blurb}</span>}
                  </span>
                  <ArrowUpRight size={20} className="flex-none text-red-600 transition-[translate] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              )}
              {p.specs.length > 0 && (
                <ul aria-label="Specifications" className="mt-4 grid grid-cols-3 gap-2 min-[1180px]:contents">
                  {p.specs.slice(0, 3).map(([name, value], i) => (
                    <li key={name} style={{ animationDelay: `${200 + i * 120}ms` }} className={`hero-rise min-[1180px]:absolute min-[1180px]:left-[calc(100%-44px)] min-[1180px]:flex min-[1180px]:items-center ${NOTES[i]}`}>
                      <span aria-hidden className="size-3.5 flex-none rounded-full border-[3px] border-white bg-red-600 shadow-pop max-[1179px]:hidden" />
                      <span aria-hidden className="h-0.5 w-14 flex-none bg-white max-[1179px]:hidden" />
                      <span className="block h-full rounded-[14px] bg-card px-3 py-2.5 min-[1180px]:px-3.5 min-[1180px]:w-[186px] min-[1180px]:shadow-pop">
                        <span className="text-[13px] leading-tight font-bold wrap-anywhere">
                          <span aria-hidden className="mr-2 text-red-600 tabular-nums max-[1179px]:hidden">0{i + 1}</span>
                          {name}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-ink-2">{value}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** The sizes are picked on the product page, so the button goes there. */
function Buy({ product: p }: { product: Parameters<typeof cheapest>[0] }) {
  const { variant, varies } = cheapest(p);
  return (
    <ProductLink slug={p.id} className={`btn btn-red ${variant.price === undefined ? "" : "pr-2"}`}>
      {p.quote ? "Ask for a price" : isSoldOut(p) ? "See details" : "Buy now"}
      {variant.price !== undefined && <span className="rounded-chip bg-white px-2.5 py-1 font-bold text-red-700 tabular-nums">{varies && "From "}{rupees(variant.price)}</span>}
    </ProductLink>
  );
}
