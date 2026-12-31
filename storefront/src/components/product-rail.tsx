import Image from "next/image";
import Link from "next/link";

import { PRODUCTS } from "@/data/store";

import { Reveal } from "./reveal";

const LATEST = PRODUCTS.slice(-4).reverse();

/** The four newest products. Two by two on a phone, one row on desktop. */
export function ProductRail() {
  return (
    <section id="products" className="wrap section">
      <Reveal className="mb-8 flex flex-wrap items-baseline gap-x-6 min-[960px]:mb-10">
        <h2 className="h-section">Latest in the range</h2>
        <Link href="/products" className="inline-flex min-h-11 items-center text-[17px] text-ink-2 underline underline-offset-4 hover:text-ink">
          See all {PRODUCTS.length} products
        </Link>
      </Reveal>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 min-[960px]:grid-cols-4 min-[960px]:gap-x-5">
        {LATEST.map((p) => (
          <li key={p.id}>
            <Link href={`/product/${p.id}`} className="group block rounded-band">
              <span className="relative block aspect-[4/5] overflow-clip rounded-band bg-card">
                <Image src={p.image} alt="" fill sizes="(min-width: 960px) 340px, 50vw" style={{ objectPosition: p.position }} className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-105" />
              </span>
              <span className="mt-4 block text-[17px] font-semibold tracking-tight">{p.name}</span>
              <span className="mt-0.5 block text-[15px] text-ink-2">{p.line}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
