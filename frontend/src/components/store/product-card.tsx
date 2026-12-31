"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ShoppingBag } from "lucide-react";

import { cn } from "@/lib/cn";
import { percentOff } from "@/lib/store-format";
import { useCart } from "@/hooks/use-cart";
import { PriceBlock } from "@/components/store/price-block";
import { StockLine } from "@/components/store/stock-line";
import { ProductPhoto } from "@/components/store/product-photo";
import { OptionPicker } from "@/components/store/option-picker";
import type { ProductBadge, ViewerBuyableProduct, ViewerProduct, ViewerQuoteProduct } from "@/shared/types/catalog";

const BADGE_LABEL: Record<ProductBadge, string> = {
  BESTSELLER: "Bestseller",
  NEW: "New",
  MADE_TO_ORDER: "Made to order",
};

const cardClass =
  "group/card flex flex-col overflow-hidden rounded-card border border-border-soft bg-surface transition-[transform,box-shadow] duration-[350ms] ease-brand hover:-translate-y-1 hover:shadow-card motion-reduce:hover:translate-y-0";

const actionClass =
  "flex h-[46px] items-center justify-center gap-2 rounded-control text-[15px] font-bold transition-[background-color,color,box-shadow] duration-200 max-sm:h-[42px] max-sm:text-sm [&_svg]:size-[18px]";

function brandLine(p: ViewerProduct) {
  return p.modelNumber ? `${p.brand.name} ${p.modelNumber}` : p.brand.name;
}

function productHref(p: ViewerProduct, sku?: string) {
  return sku ? `/product/${p.slug}?v=${encodeURIComponent(sku)}` : `/product/${p.slug}`;
}

function CardMedia({ product, href, discount }: { product: ViewerProduct; href: string; discount?: number }) {
  const tags = [
    ...product.badges.map((b) => ({
      key: b,
      label: BADGE_LABEL[b],
      tone: b === "MADE_TO_ORDER" ? "bg-grey-900 text-grey-0" : "bg-red-600 text-white",
    })),
    ...(discount ? [{ key: "off", label: `−${discount}%`, tone: "bg-white text-grey-950" }] : []),
  ];
  return (
    <Link href={href} tabIndex={-1} aria-hidden className="relative block aspect-square overflow-hidden bg-grey-50">
      <ProductPhoto
        image={product.image}
        sizes="(min-width: 1180px) 300px, (min-width: 960px) 33vw, 50vw"
        className="transition-transform duration-700 ease-brand group-hover/card:scale-105"
      />
      {tags.length > 0 && (
        <span className="absolute top-3 left-3 flex flex-wrap gap-1.5 max-sm:top-2.5 max-sm:left-2.5">
          {tags.map((t, i) => (
            <span
              key={t.key}
              className={cn("rounded-chip px-[9px] py-[5px] text-xs font-bold shadow-badge", t.tone, i > 0 && "max-sm:hidden")}
            >
              {t.label}
            </span>
          ))}
        </span>
      )}
    </Link>
  );
}

function SpecStrip({ highlights }: { highlights: ViewerProduct["highlights"] }) {
  return (
    <p className="flex items-center justify-between gap-2 bg-grey-200 px-3.5 py-[9px] text-[12.5px] font-semibold text-grey-900 max-sm:px-2.5 max-sm:py-[7px] max-sm:text-[11px]">
      <span className="truncate">{highlights[0]}</span>
      {highlights[1] && <span className="flex-none text-grey-600 max-sm:hidden">{highlights[1]}</span>}
    </p>
  );
}

function BuyableCard({ product }: { product: ViewerBuyableProduct }) {
  const [selected, setSelected] = useState(product.defaultVariant);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { add } = useCart();
  const variant = product.variants[selected] ?? product.variants[0];
  const outOfStock = variant.stock.state === "OUT_OF_STOCK";
  const href = productHref(product, variant.sku);
  const discount = variant.price.mrpPaise ? percentOff(variant.price.amountPaise, variant.price.mrpPaise) : 0;

  useEffect(() => () => clearTimeout(timer.current), []);

  const onAdd = () => {
    add(variant.id, 1, `${product.name}, ${variant.label}`);
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1500);
  };

  return (
    <article className={cardClass}>
      <CardMedia product={product} href={href} discount={discount || undefined} />
      <SpecStrip highlights={product.highlights} />
      <div className="flex flex-1 flex-col gap-2.5 p-4 pb-[18px] max-sm:gap-2 max-sm:p-3 max-sm:pb-3.5">
        <span className="text-[12.5px] font-bold tracking-[0.04em] text-grey-500 uppercase">{brandLine(product)}</span>
        <h3 className="text-[16.5px] leading-[1.3] font-bold tracking-[-0.01em] max-sm:text-[14.5px]">
          <Link href={href} className="line-clamp-2 hover:underline hover:underline-offset-2">
            {product.name}
          </Link>
        </h3>
        {product.variants.length > 1 && (
          <OptionPicker
            name={product.optionName}
            options={product.variants.map((v) => ({
              id: v.id,
              label: v.label,
              swatch: v.swatch,
              unavailable: v.stock.state === "OUT_OF_STOCK",
            }))}
            selected={selected}
            onSelect={setSelected}
          />
        )}
        <PriceBlock price={variant.price} outOfStock={outOfStock} className="mt-auto" />
        <StockLine stock={variant.stock} />
        {outOfStock ? (
          <button type="button" disabled className={cn(actionClass, "bg-grey-100 text-grey-600")}>
            Out of stock
          </button>
        ) : (
          <button
            type="button"
            onClick={onAdd}
            className={cn(
              actionClass,
              added
                ? "bg-success text-grey-0"
                : "shadow-[inset_0_0_0_1.5px_var(--color-grey-900)] hover:bg-grey-900 hover:text-grey-0",
            )}
          >
            {added ? <Check aria-hidden /> : <ShoppingBag aria-hidden strokeWidth={1.75} />}
            {added ? "Added" : "Add to cart"}
            <span className="sr-only">
              : {product.name}, {variant.label}
            </span>
          </button>
        )}
      </div>
    </article>
  );
}

function QuoteCard({ product }: { product: ViewerQuoteProduct }) {
  const href = productHref(product);
  return (
    <article className={cardClass}>
      <CardMedia product={product} href={href} />
      <SpecStrip highlights={product.highlights} />
      <div className="flex flex-1 flex-col gap-2.5 p-4 pb-[18px] max-sm:gap-2 max-sm:p-3 max-sm:pb-3.5">
        <span className="text-[12.5px] font-bold tracking-[0.04em] text-grey-500 uppercase">{brandLine(product)}</span>
        <h3 className="text-[16.5px] leading-[1.3] font-bold tracking-[-0.01em] max-sm:text-[14.5px]">
          <Link href={href} className="line-clamp-2 hover:underline hover:underline-offset-2">
            {product.name}
          </Link>
        </h3>
        <ul className="flex flex-wrap gap-1.5">
          {product.quoteTypes.map((t) => (
            <li key={t} className="rounded-chip bg-grey-50 px-2 py-1 text-[12.5px] font-semibold text-grey-700">
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-auto flex flex-col gap-1">
          <b className="text-[17px] font-extrabold tracking-[-0.02em]">Price on request</b>
          <span className="text-[12.5px] text-grey-500">{product.quoteNote}</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-grey-600">
          <span aria-hidden className="size-[7px] rounded-full bg-current" />
          {product.leadTime}
        </span>
        <Link href={href} className={cn(actionClass, "shadow-[inset_0_0_0_1.5px_var(--color-grey-900)] hover:bg-grey-900 hover:text-grey-0")}>
          View details
          <span className="sr-only">: {product.name}</span>
        </Link>
      </div>
    </article>
  );
}

export function ProductCard({ product }: { product: ViewerProduct }) {
  return product.kind === "QUOTE" ? <QuoteCard product={product} /> : <BuyableCard product={product} />;
}
