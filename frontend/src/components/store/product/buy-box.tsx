"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ShoppingBag } from "lucide-react";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/store-format";
import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/store/ui/button";
import { QuantityStepper } from "@/components/store/ui/quantity-stepper";
import { OptionPicker } from "@/components/store/option-picker";
import { PriceBlock } from "@/components/store/price-block";
import { StockLine } from "@/components/store/stock-line";
import { MAX_LINE_QUANTITY } from "@/shared/schemas/cart";
import type { ViewerBuyableProduct, ViewerQuoteProduct } from "@/shared/types/catalog";

/** Keeps ?v=SKU in the address bar without a server round trip (frontend.md §6.3). */
function replaceVariantInUrl(sku: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("v", sku);
  window.history.replaceState(window.history.state, "", url);
}

/**
 * True once the element has scrolled up out of view (under the sticky header).
 * Uses the scroll position rather than IntersectionObserver, which misses
 * jumps and fast flings that skip straight past the element.
 */
function useScrolledPast(ref: React.RefObject<HTMLElement | null>, offset = 80) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const el = ref.current;
      if (el) setPast(el.getBoundingClientRect().bottom < offset);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [ref, offset]);
  return past;
}

export function BuyableBuyBox({ product, initialSku }: { product: ViewerBuyableProduct; initialSku?: string }) {
  const start = product.variants.findIndex((v) => v.sku === initialSku);
  const [selected, setSelected] = useState(start >= 0 ? start : product.defaultVariant);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mainCta = useRef<HTMLDivElement>(null);
  const showBar = useScrolledPast(mainCta);
  const { add } = useCart();

  const variant = product.variants[selected] ?? product.variants[0];
  const out = variant.stock.state === "OUT_OF_STOCK";
  const max = variant.stock.state === "LOW_STOCK" ? variant.stock.available : MAX_LINE_QUANTITY;
  const quantity = Math.min(qty, max);
  const single = product.variants.length === 1;

  useEffect(() => () => clearTimeout(timer.current), []);

  const choose = (i: number) => {
    setSelected(i);
    replaceVariantInUrl(product.variants[i].sku);
  };

  const onAdd = () => {
    if (out) return;
    add(variant.id, quantity, `${product.name}, ${variant.label}`);
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), 1500);
  };

  const addButton = (compact = false) =>
    out ? (
      <Button variant="secondary" size={compact ? "md" : "lg"} disabled className="flex-1">
        Out of stock
      </Button>
    ) : (
      <Button variant={added ? "success" : "action"} size={compact ? "md" : "lg"} onClick={onAdd} className="flex-1">
        {added ? <Check aria-hidden /> : <ShoppingBag strokeWidth={1.75} aria-hidden />}
        {added ? "Added" : "Add to cart"}
      </Button>
    );

  return (
    <div className="flex flex-col gap-6">
      <div key={variant.id} className="animate-overlay-in">
        <PriceBlock price={variant.price} outOfStock={out} size="full" />
      </div>

      {!single && (
        <div>
          <p className="mb-2.5 text-[15px] text-grey-600">
            {product.optionName}: <b className="font-semibold text-grey-900">{variant.label}</b>
          </p>
          <OptionPicker
            name={product.optionName}
            size="lg"
            selected={selected}
            onSelect={choose}
            options={product.variants.map((v) => ({ id: v.id, label: v.label, swatch: v.swatch, unavailable: v.stock.state === "OUT_OF_STOCK" }))}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <StockLine stock={variant.stock} className="text-[14.5px]" />
        <span className="font-mono text-[13px] text-grey-500">SKU {variant.sku}</span>
      </div>

      <div ref={mainCta} className="flex flex-col gap-3">
        <div className="flex gap-3">
          {!out && (
            <QuantityStepper
              value={quantity}
              onChange={setQty}
              max={max}
              label={`Quantity, ${variant.price.unitLabel}`}
            />
          )}
          {addButton()}
        </div>
        {variant.stock.state === "LOW_STOCK" && (
          <p className="text-[13px] text-grey-600">You can order up to {variant.stock.available} now.</p>
        )}
        {out && !single && <p className="text-[13px] text-grey-600">This option is out of stock. Choose another {product.optionName.toLowerCase()}.</p>}
      </div>

      {/* Phones: keep price and Add to cart in reach once the main button scrolls away. */}
      <div
        aria-hidden={!showBar}
        inert={!showBar}
        className={cn(
          "fixed inset-x-0 bottom-16 z-[54] flex items-center gap-3 border-t border-border bg-surface px-4 py-3 shadow-[0_-8px_24px_-16px_rgb(22_22_22/0.35)] transition-transform duration-300 ease-brand md:hidden",
          showBar ? "translate-y-0" : "pointer-events-none translate-y-[calc(100%+64px)]",
        )}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] text-grey-600">{variant.label}</p>
          <p className="text-[18px] font-extrabold tabular">{formatMoney(variant.price.amountPaise)}</p>
        </div>
        <div className="flex w-[52%]">{addButton(true)}</div>
      </div>
    </div>
  );
}

/** Made-to-order items show their price status, types and lead time only. */
export function QuoteBuyBox({ product }: { product: ViewerQuoteProduct }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <b className="text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em]">Price on request</b>
        <span className="text-[14.5px] text-grey-600">{product.quoteNote}</span>
      </div>
      <div>
        <p className="mb-2.5 text-[15px] text-grey-600">Available as</p>
        <ul className="flex flex-wrap gap-2">
          {product.quoteTypes.map((t) => (
            <li key={t} className="rounded-chip bg-grey-50 px-3 py-1.5 text-[14px] font-semibold text-grey-700">
              {t}
            </li>
          ))}
        </ul>
      </div>
      <span className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-grey-600">
        <span aria-hidden className="size-[7px] rounded-full bg-current" />
        {product.leadTime}
      </span>
    </div>
  );
}
