"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { cheapest, hasChoices, isSoldOut, type Product } from "@/data/store";
import { addToCart } from "@/lib/cart";

import { SaveButton } from "./cart-parts";
import { Price, Stock } from "./price";

const NO_PHOTO = "/images/no-photo.svg";
/** An outline that fills on hover: twelve solid red buttons would drown the prices. */
const action = "btn relative mt-2.5 min-h-11 w-full border border-red-600 px-2 text-red-600 hover:bg-red-600 hover:text-white active:bg-red-700";

/**
 * A product on the home page, on Products and under "More from this category".
 * The whole card opens the product page. The heart, the button and the `children` (size links) sit on top of it as stops of their own.
 * With `onOpen` the sizes are picked in a popup instead of on the product page. `sizes` has to match the grid around the card.
 * Links to a product are never prefetched, here and everywhere else: each one would make the server read the whole catalogue again.
 */
export function ProductCard({ product: p, heading: Heading = "h3", sizes, preload, onOpen, children }: { product: Product; heading?: "h2" | "h3"; sizes: string; preload?: boolean; onOpen?: () => void; children?: React.ReactNode }) {
  const { variant, varies } = cheapest(p);
  const page = `/product/${p.id}`;
  const soldOut = isSoldOut(p);
  const label = soldOut ? "See details" : p.quote ? "Ask for a price" : hasChoices(p) ? "Choose options" : "Add to cart";
  const act = soldOut ? undefined : hasChoices(p) ? onOpen : () => addToCart([{ id: p.id, variantId: variant.id }]);
  const text = (
    <>
      {label}
      <span className="sr-only">: {p.name}</span>
    </>
  );
  return (
    <article className="group relative flex h-full flex-col rounded-[24px] border border-line bg-card p-2 transition-colors hover:border-line-strong">
      <div className="relative aspect-square overflow-clip rounded-[16px] bg-raised">
        <Photo key={p.image} src={p.image} sizes={sizes} preload={preload} />
      </div>
      <div className="flex flex-1 flex-col px-1.5 pt-3">
        <Heading className="line-clamp-2 text-[15px] leading-snug font-bold tracking-tight sm:text-base">
          <Link href={page} prefetch={false} className="after:absolute after:inset-0 after:rounded-[24px] focus-visible:outline-none! focus-visible:after:outline-2 focus-visible:after:outline-ink">
            {p.name}
          </Link>
        </Heading>
        <p className="mt-0.5 truncate text-sm text-ink-2">{p.line}</p>
        {/* The rating summary goes here. */}
        {children}
        <div className="mt-auto grid gap-1 pt-2">
          {/* As high as a price with its MRP and tax, so the rows line up when a quote product stands beside one to buy. */}
          <div className="min-h-[67px]">{p.quote ? <p className="text-base leading-7 font-extrabold tracking-[-0.02em]">Price on request</p> : <Price product={p} variant={variant} card from={varies} />}</div>
          <p className="flex min-h-[22px] items-center">{p.quote ? p.leadTime && <span className="truncate text-sm text-ink-2">Ready in: {p.leadTime}</span> : <Stock product={p} variant={variant} any={p.variants.length > 1} />}</p>
        </div>
      </div>
      {act ? (
        <button type="button" onClick={act} className={action}>
          {text}
        </button>
      ) : (
        <Link href={page} prefetch={false} className={action}>
          {text}
        </Link>
      )}
      {/* The white edge keeps the focus ring in sight on a dark photo. */}
      <SaveButton id={p.id} className="absolute! top-4 right-4 focus-visible:shadow-[0_0_0_6px_var(--color-page)]" />
    </article>
  );
}

/** Also on the home page's hero. A photo that can't be loaded gives way to an empty one. next/image also reports one that failed before React started. */
export function Photo({ src, sizes, preload }: { src: string; sizes: string; preload?: boolean }) {
  const [broken, setBroken] = useState(false);
  return <Image src={broken ? NO_PHOTO : src} alt="" fill sizes={sizes} preload={preload} onError={() => setBroken(true)} className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-105" />;
}
