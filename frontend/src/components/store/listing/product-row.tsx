"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ShoppingBag } from "lucide-react";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/store-format";
import { useCart } from "@/hooks/use-cart";
import { ProductPhoto } from "@/components/store/product-photo";
import { StockLine } from "@/components/store/stock-line";
import type { ViewerProduct } from "@/shared/types/catalog";

const action =
  "inline-flex h-11 items-center justify-center gap-2 rounded-control px-4 text-[14.5px] font-bold whitespace-nowrap transition-[background-color,color,box-shadow] duration-200 [&_svg]:size-[18px]";

/**
 * One product per row with its key specs side by side, so electricians can
 * compare cables and panels quickly (frontend.md §6.2, list view).
 */
export function ProductRow({ product }: { product: ViewerProduct }) {
  const { add } = useCart();
  const [added, setAdded] = useState(false);
  const href = `/product/${product.slug}`;
  const brand = product.modelNumber ? `${product.brand.name} ${product.modelNumber}` : product.brand.name;

  let priceBlock: React.ReactNode;
  let stock: React.ReactNode = null;
  let cta: React.ReactNode;

  if (product.kind === "QUOTE") {
    priceBlock = (
      <>
        <b className="text-[17px] font-extrabold">Price on request</b>
        <span className="text-[12.5px] text-grey-500">{product.quoteNote}</span>
      </>
    );
    stock = <span className="text-[13px] font-semibold text-grey-600">{product.leadTime}</span>;
    cta = (
      <Link href={href} className={cn(action, "shadow-[inset_0_0_0_1.5px_var(--color-grey-900)] hover:bg-grey-900 hover:text-grey-0")}>
        View details
        <span className="sr-only">: {product.name}</span>
      </Link>
    );
  } else {
    const prices = product.variants.map((v) => v.price.amountPaise);
    const min = Math.min(...prices);
    const varies = prices.some((p) => p !== min);
    const first = product.variants[0];
    const allOut = product.variants.every((v) => v.stock.state === "OUT_OF_STOCK");
    const single = product.variants.length === 1;
    priceBlock = (
      <>
        <b className="text-[19px] font-extrabold tracking-[-0.02em] tabular">
          {varies && <span className="mr-1 text-sm font-semibold text-grey-500">From</span>}
          {formatMoney(min)}
        </b>
        <span className="text-[12.5px] text-grey-500">
          {first.price.displayMode === "INCL_GST" ? "Incl. GST" : "+ GST"} · {first.price.unitLabel}
        </span>
      </>
    );
    stock = single ? (
      <StockLine stock={first.stock} />
    ) : allOut ? (
      <StockLine stock={{ state: "OUT_OF_STOCK" }} />
    ) : (
      <span className="text-[13px] font-semibold text-grey-600">
        {product.variants.length} {product.optionName.toLowerCase()} options
      </span>
    );
    cta =
      single && !allOut ? (
        <button
          type="button"
          onClick={() => {
            add(first.id, 1, product.name);
            setAdded(true);
            setTimeout(() => setAdded(false), 1500);
          }}
          className={cn(
            action,
            added ? "bg-success text-grey-0" : "shadow-[inset_0_0_0_1.5px_var(--color-grey-900)] hover:bg-grey-900 hover:text-grey-0",
          )}
        >
          {added ? <Check aria-hidden /> : <ShoppingBag strokeWidth={1.75} aria-hidden />}
          {added ? "Added" : "Add to cart"}
          <span className="sr-only">: {product.name}</span>
        </button>
      ) : (
        <Link href={href} className={cn(action, "shadow-[inset_0_0_0_1.5px_var(--color-grey-900)] hover:bg-grey-900 hover:text-grey-0")}>
          {allOut ? "View details" : "Choose option"}
          <span className="sr-only">: {product.name}</span>
        </Link>
      );
  }

  return (
    <article className="grid grid-cols-[88px_minmax(0,1fr)] gap-x-4 gap-y-3 rounded-card border border-border-soft bg-surface p-3.5 transition-[border-color] duration-200 hover:border-grey-300 sm:grid-cols-[112px_minmax(0,1fr)] md:grid-cols-[112px_minmax(0,1fr)_200px_auto] md:items-center md:gap-x-6 md:p-4">
      <Link href={href} tabIndex={-1} aria-hidden className="relative row-span-2 aspect-square overflow-hidden rounded-tile bg-grey-50 md:row-span-1">
        <ProductPhoto image={product.image} sizes="112px" compact />
      </Link>
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-[0.04em] text-grey-500 uppercase">{brand}</p>
        <h3 className="mt-0.5 text-[16px] leading-snug font-bold">
          <Link href={href} className="hover:underline hover:underline-offset-2">
            {product.name}
          </Link>
        </h3>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {product.highlights.filter(Boolean).map((h) => (
            <li key={h} className="rounded-chip bg-grey-50 px-2 py-1 text-[12.5px] font-semibold text-grey-700">
              {h}
            </li>
          ))}
          {product.kind === "BUYABLE" && product.variants.length > 1 && (
            <li className="rounded-chip bg-grey-50 px-2 py-1 text-[12.5px] font-semibold text-grey-700">
              {product.variants.map((v) => v.label).join(" · ")}
            </li>
          )}
        </ul>
      </div>
      <div className="flex flex-col gap-0.5 md:items-start">
        {priceBlock}
        <span className="mt-1">{stock}</span>
      </div>
      <div className="col-span-2 md:col-span-1 md:justify-self-end [&>*]:w-full md:[&>*]:w-auto">{cta}</div>
    </article>
  );
}
