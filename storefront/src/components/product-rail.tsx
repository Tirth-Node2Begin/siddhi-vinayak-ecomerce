"use client";

import Link from "next/link";

import { isSoldOut, type Product } from "@/data/store";
import { useCatalogue } from "@/lib/catalogue-context";

import { CardsToCome } from "./cards-to-come";
import { ProductCard } from "./product-card";

/** Twelve fill every row of two, three and four. Phones stop at eight, and five across at ten. */
const SHOWN = 12;
const hide = (i: number) => (i >= 10 ? "max-md:hidden xl:hidden" : i >= 8 ? "max-md:hidden" : "");

/** What is marked as featured, then the newest. What is sold out comes last. */
const rank = (p: Product) => (isSoldOut(p) ? 2 : p.featured ? 0 : 1);

/** The products at the top of the home page. Not in a Reveal: that hides them until the JavaScript runs. */
export function ProductRail() {
  const { products, ready } = useCatalogue();
  if (!ready) return <div className="wrap pt-14 pb-12 min-[960px]:pb-16"><CardsToCome className="lg:grid-cols-4 xl:grid-cols-5" /></div>;
  const all = products.length === 1 ? "See all products" : `See all ${products.length} products`;
  const shown = products.toSorted((a, b) => rank(a) - rank(b) || b.publishedAt.localeCompare(a.publishedAt)).slice(0, SHOWN);
  return (
    <section id="products" aria-labelledby="products-title" className="wrap pb-12 md:pt-1.5 min-[960px]:pb-16">
      {shown.length ? (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3 md:mb-2">
            <h2 id="products-title" className="text-xl font-bold tracking-[-0.03em] md:text-2xl">
              Featured products
            </h2>
            <Link href="/products" className="inline-flex min-h-11 items-center text-[15px] whitespace-nowrap text-ink-2 underline underline-offset-4 hover:text-ink">
              {all}
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 min-[960px]:gap-4 xl:grid-cols-5">
            {shown.map((p, i) => (
              <li key={p.id} className={hide(i)}>
                <ProductCard product={p} preload={i < 2} sizes="(min-width: 1384px) 236px, (min-width: 1280px) 17vw, (min-width: 1024px) 21vw, (min-width: 768px) 29vw, 42vw" />
              </li>
            ))}
          </ul>
          <Link href="/products" className="btn mt-6 w-full border border-line-strong hover:bg-raised md:mx-auto md:flex md:w-fit min-[960px]:mt-8">
            {all}
          </Link>
        </>
      ) : (
        <div className="mt-4 grid justify-items-center gap-5 rounded-band border border-line px-5 py-16 text-center">
          <h2 id="products-title" className="text-xl font-bold tracking-tight">
            No products to show yet
          </h2>
          <p className="max-w-[42ch] text-ink-2">Tell us what you need and we&apos;ll get back to you.</p>
          <Link href="/contact?for=site" className="btn btn-red">
            Request a site quote
          </Link>
        </div>
      )}
    </section>
  );
}
