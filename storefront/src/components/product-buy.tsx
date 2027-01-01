"use client";

import { ShoppingBag } from "lucide-react";
import { useMotionValueEvent, useScroll } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useRef, useState } from "react";

import { amount, isLow, LENGTHS, type Option, type Product, type Variant, variantLabel } from "@/data/store";
import { addToCart } from "@/lib/cart";
import { MAX_QTY } from "@/lib/order-status";

import { SaveButton, Stepper } from "./cart-parts";
import { ContactForm } from "./contact-form";
import { Price, rupees, Stock } from "./price";

/** Opens on what the address asks for: a SKU, or an option's value such as "20 W". Otherwise on the first one in stock. */
function opening(p: Product, picked: string) {
  const score = (v: Variant) => Number(v.sku === picked || Object.values(v.options).includes(picked));
  const best = p.variants.toSorted((a, b) => score(b) - score(a) || Number(b.stock > 0) - Number(a.stock > 0))[0]!;
  return best.id;
}

/**
 * Pick, say how many, add. On the product page the picks stay in the address (?v=), so a shared link opens on the same ones.
 * The popup on Products passes `onAdded`: it closes on add, and leaves the address and the phone bar alone.
 * A product sold by quote has a form instead of a price and a cart button.
 */
export function ProductBuy({ product: p, picked = "", onAdded }: { product: Product; picked?: string; onAdded?: () => void }) {
  const [variantId, setVariantId] = useState(() => opening(p, picked));
  const variant = p.variants.find((v) => v.id === variantId) ?? p.variants[0]!;
  const label = variantLabel(p, variant);
  const out = !p.quote && variant.stock <= 0;
  // A quote can be for any quantity. An order can't be for more than there is.
  const max = p.quote ? MAX_QTY : Math.max(1, Math.min(MAX_QTY, variant.stock));
  const byLength = p.unit === "METRE";
  const [wanted, setQty] = useState(byLength ? LENGTHS[0]! : 1);
  const qty = Math.min(wanted, max);
  const lengths = LENGTHS.filter((n) => n <= max);
  // Wiring is planned in metres, so a number of coils also says how much cable that is.
  const total = variant.metres && (
    <p role="status" className="text-sm text-ink-2 tabular-nums">
      {amount(qty, p.unit)}, {(qty * variant.metres).toLocaleString("en-IN")} m in total
    </p>
  );

  // Phones: the bar comes in once the real button has scrolled away.
  const button = useRef<HTMLButtonElement>(null);
  const { scrollY } = useScroll();
  const [past, setPast] = useState(false);
  useMotionValueEvent(scrollY, "change", () => setPast(Boolean(button.current && button.current.getBoundingClientRect().bottom < 90)));

  /** Always lands on a size and colour that exists: the one with this value that keeps most of the other picks. */
  const choose = (name: string, value: string) => {
    const same = (v: Variant) => p.options.filter((o) => v.options[o.name] === variant.options[o.name]).length;
    const next = p.variants.filter((v) => v.options[name] === value).toSorted((a, b) => same(b) - same(a) || Number(b.stock > 0) - Number(a.stock > 0))[0]!;
    setVariantId(next.id);
    if (!onAdded) window.history.replaceState(null, "", `?v=${encodeURIComponent(next.sku)}`);
  };
  const pickers = p.options.map((o) => <Picker key={o.name} option={o} value={variant.options[o.name]!} onPick={(v) => choose(o.name, v)} joined={Boolean(onAdded) && o.values.length < 5} />);

  if (p.quote) {
    if (onAdded)
      return (
        <Link href={`/product/${p.id}`} prefetch={false} className="btn btn-red mt-auto min-h-[46px]">
          Ask for a price
        </Link>
      );
    return (
      <div className="grid gap-6">
        <div>
          <p className="text-[22px] font-extrabold tracking-[-0.02em]">Price on request</p>
          {p.leadTime && <p className="mt-1 text-ink-2">Ready in: {p.leadTime}</p>}
        </div>
        {pickers}
        <div className="flex flex-wrap items-center gap-3">
          <Stepper value={qty} onChange={setQty} label={p.name} unit={p.unit} className="h-[52px] rounded-control" />
          <SaveButton id={p.id} className="border border-line-strong" />
          {total}
        </div>
        <ContactForm about={{ productId: p.uuid, variantId: variant.id, quantity: qty }} message="Rating, size or drawing details" send="Ask for a price" className="" />
      </div>
    );
  }

  return (
    <>
      <form
        id="buy"
        className={`grid ${onAdded ? "mt-auto gap-4" : "gap-6"}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (out) return;
          onAdded?.();
          addToCart([{ id: p.id, variantId: variant.id, qty }]);
        }}
      >
        <Price product={p} variant={variant} large />
        {pickers}
        {byLength && lengths.length > 0 && (
          <Picker
            option={{ name: "Length", values: lengths.map((n) => amount(n, p.unit)) }}
            value={amount(qty, p.unit)}
            onPick={(v) => setQty(parseInt(v, 10))}
            joined={Boolean(onAdded)}
          />
        )}
        <p className="flex flex-wrap items-center justify-between gap-3">
          <Stock product={p} variant={variant} />
          <span className="font-mono text-[13px] text-ink-3">SKU {variant.sku}</span>
        </p>
        {total}
        {/* In the popup this row stays in sight while the choices scroll under it. Phones drop the "m": the length is written just above. */}
        <div className={`flex items-center gap-2 max-sm:[&_[data-unit]]:hidden ${onAdded ? "sticky -bottom-4 z-10 -mx-2 -mt-2 -mb-4 bg-card p-2 pb-4" : ""}`}>
          <Stepper value={qty} onChange={setQty} label={p.name} unit={p.unit} max={max} className={onAdded ? "rounded-full" : "h-[52px] rounded-control"} />
          <button ref={button} type="submit" disabled={out} className={`btn btn-red flex-1 disabled:opacity-50 whitespace-nowrap max-sm:px-3 ${onAdded ? "min-h-[46px]" : "min-h-[52px] shadow-[0_10px_24px_-12px_rgb(190_22_34/0.7)]"}`}>
            {!onAdded && <ShoppingBag size={18} strokeWidth={1.75} aria-hidden className="max-[379px]:hidden" />}
            {out ? "Out of stock" : "Add to cart"}
          </button>
          {/* The smallest phones have no room for it. The product card has one too. */}
          <SaveButton id={p.id} className="border border-line-strong max-[379px]:hidden" />
        </div>
        {!out && isLow(variant) && <p className="-mt-3 text-[13px] text-ink-2">You can order up to {amount(max, p.unit).replace("× ", "")} now.</p>}
      </form>

      {!onAdded && (
        <div inert={!past} className={`fixed inset-x-3 bottom-3 z-30 flex items-center gap-3 rounded-card border border-line bg-page/90 p-2.5 pl-4 shadow-pop backdrop-blur-xl transition-transform duration-300 ease-out-soft min-[960px]:hidden ${past ? "" : "translate-y-[calc(100%+20px)]"}`}>
          <p className="min-w-0 flex-1">
            <span className="block truncate text-sm text-ink-2">{[label, amount(qty, p.unit)].filter(Boolean).join(", ")}</span>
            <span className="block truncate text-lg font-extrabold tabular-nums">{variant.price === undefined ? p.name : rupees(variant.price)}</span>
          </p>
          <button type="submit" form="buy" disabled={out} className="btn btn-red disabled:opacity-50">
            {out ? "Out of stock" : "Add to cart"}
          </button>
        </div>
      )}
    </>
  );
}

/** Real radio buttons, so arrow keys work. A typed length that isn't on a button leaves none of them marked. `joined` is the popup's one-row bar. */
function Picker({ option: o, value, onPick, joined }: { option: Option; value: string; onPick: (v: string) => void; joined: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[15px] text-ink-2">
        {o.name}: <b className="font-semibold text-ink tabular-nums">{value}</b>
      </legend>
      <div className={o.swatches ? "-ml-1 flex gap-1" : joined ? "grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-line-strong bg-page p-1" : "flex flex-wrap gap-2"}>
        {o.values.map((v, i) => {
          const radio = <input type="radio" name={o.name} value={v} aria-label={v} checked={v === value} onChange={() => onPick(v)} className="sr-only" />;
          return o.swatches ? (
            <label key={v} title={v} className={`relative grid size-11 cursor-pointer place-items-center rounded-full border-2 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ink ${v === value ? "chosen border-ink" : "border-transparent hover:border-line-strong"}`}>
              {radio}
              <span className="size-8 rounded-full border border-ink/40 forced-color-adjust-none" style={{ backgroundColor: o.swatches[i] }} />
            </label>
          ) : !joined ? (
            <label key={v} className={`relative grid h-11 min-w-16 cursor-pointer place-items-center rounded-control border px-4 text-[15px] font-semibold transition-[border-color,color,box-shadow] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${v === value ? "chosen border-ink bg-raised text-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line-strong text-ink-2 hover:border-ink hover:text-ink"}`}>
              {radio}
              {v}
            </label>
          ) : (
            <label key={v} className={`relative grid h-11 cursor-pointer place-items-center rounded-control px-1 text-center text-[15px] leading-tight font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ink ${v === value ? "chosen text-page" : "text-ink-2 hover:text-ink"}`}>
              {radio}
              {v === value && <m.span layoutId={`marker-${o.name}`} transition={{ type: "spring", stiffness: 420, damping: 38 }} className="chosen absolute inset-0 rounded-control bg-ink" />}
              <span className="relative">{v}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
