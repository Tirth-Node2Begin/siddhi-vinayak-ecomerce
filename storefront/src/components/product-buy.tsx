"use client";

import { ShoppingBag } from "lucide-react";
import { useMotionValueEvent, useScroll } from "motion/react";
import * as m from "motion/react-m";
import { useRef, useState } from "react";

import type { Details } from "@/data/details";
import { amount, LENGTHS, metres, type Option, type Product, unitName } from "@/data/store";
import { addToCart } from "@/lib/cart";
import { MAX_QTY } from "@/lib/order-status";

import { SaveButton, Stepper } from "./cart-parts";
import { isLow, Price, rupees, Stock } from "./price";

/**
 * Pick, say how many, add. On the product page the picks stay in the address (?v=), so a shared link opens on the same ones.
 * The page passes `details` for the price and stock. The popup on Products passes `onAdded`: it closes on add, and leaves the address and the phone bar alone.
 */
export function ProductBuy({ product: p, details: d, picked = "", onAdded }: { product: Product; details?: Details; picked?: string; onAdded?: () => void }) {
  const options = p.options ?? [];
  const [values, setValues] = useState(() => options.map((o) => o.values.find((v) => picked.split(",").includes(v)) ?? o.values[0]!));
  const variant = d?.variants?.[values.find((v) => d.variants![v]) ?? ""];
  const max = variant && isLow(variant) ? variant.stock : MAX_QTY;
  const [wanted, setQty] = useState(p.unit ? LENGTHS[p.unit][0]! : 1);
  const qty = Math.min(wanted, max);
  const [note, setNote] = useState("");

  // Phones: the bar comes in once the real button has scrolled away.
  const button = useRef<HTMLButtonElement>(null);
  const { scrollY } = useScroll();
  const [past, setPast] = useState(false);
  useMotionValueEvent(scrollY, "change", () => setPast(button.current!.getBoundingClientRect().bottom < 90));

  const choose = (at: number, v: string) => {
    const next = values.with(at, v);
    setValues(next);
    if (!onAdded) window.history.replaceState(null, "", `?v=${encodeURIComponent(next.join(","))}`);
  };

  return (
    <>
      <form
        id="buy"
        className={`grid ${onAdded ? "mt-auto gap-4" : "gap-6"}`}
        onSubmit={(e) => {
          e.preventDefault();
          onAdded?.();
          addToCart([{ id: p.id, qty, note: [...values, note.trim()].filter(Boolean).join(", ") }]);
        }}
      >
        {variant && <Price variant={variant} per={d!.per} large />}
        {options.map((o, i) => (
          <Picker key={o.name} option={o} value={values[i]!} onPick={(v) => choose(i, v)} joined={Boolean(onAdded)} />
        ))}
        {p.unit && (
          <Picker
            option={{ name: "Length", values: LENGTHS[p.unit].map((n) => metres(n, p.unit!)) }}
            value={metres(qty, p.unit)}
            shown={p.unit === "coil" ? `${metres(qty, p.unit)}, ${qty} ${unitName(qty, p.unit)}` : undefined}
            onPick={(v) => setQty(LENGTHS[p.unit!].find((n) => metres(n, p.unit!) === v)!)}
            joined={Boolean(onAdded)}
          />
        )}
        {p.madeToOrder && (
          <label className="block">
            <span className="text-[15px] text-ink-2">Rating, size or drawing details</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} required maxLength={160} placeholder="Tell us what you need" className="mt-2 h-12 w-full scroll-mt-40 rounded-2xl border border-line-strong bg-page px-4 placeholder:text-ink-3 focus-visible:border-ink focus-visible:outline-none" />
          </label>
        )}
        {variant && (
          <p className="flex flex-wrap items-center justify-between gap-3">
            <Stock variant={variant} />
            <span className="font-mono text-[13px] text-ink-3">SKU {variant.sku}</span>
          </p>
        )}
        {d?.quote && (
          <p className="flex flex-wrap items-center justify-between gap-3 text-[14.5px] text-ink-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span aria-hidden className="size-[7px] rounded-full bg-current" />
              {d.quote[0]}
            </span>
            {d.quote[1]}
          </p>
        )}
        {/* In the popup this row stays in sight while the choices scroll under it. Phones drop the "m": the length is written just above. */}
        <div className={`flex items-center gap-2 max-sm:[&_[data-unit]]:hidden ${onAdded ? "sticky -bottom-4 z-10 -mx-2 -mt-2 -mb-4 bg-panel p-2 pb-4" : ""}`}>
          <Stepper value={qty} onChange={setQty} label={p.name} unit={p.unit} max={max} className={onAdded ? "rounded-full" : "h-[52px] rounded-control"} />
          <button ref={button} type="submit" className={`btn btn-red flex-1 whitespace-nowrap max-sm:px-3 ${onAdded ? "min-h-[46px]" : "min-h-[52px] shadow-[0_10px_24px_-12px_rgb(190_22_34/0.7)]"}`}>
            {!onAdded && <ShoppingBag size={18} strokeWidth={1.75} aria-hidden className="max-[379px]:hidden" />}
            Add to cart
          </button>
          {/* The smallest phones have no room for it. The product card has one too. */}
          <SaveButton id={p.id} className="border border-line-strong max-[379px]:hidden" />
        </div>
        {max < MAX_QTY && <p className="-mt-3 text-[13px] text-ink-2">You can order up to {max} now.</p>}
      </form>

      {!onAdded && (
        <div inert={!past} className={`fixed inset-x-3 bottom-3 z-30 flex items-center gap-3 rounded-card border border-line bg-page/90 p-2.5 pl-4 backdrop-blur-xl transition-transform duration-300 ease-out-soft min-[960px]:hidden ${past ? "" : "translate-y-[calc(100%+20px)]"}`}>
          <p className="min-w-0 flex-1">
            <span className="block truncate text-sm text-ink-2">{[...values, amount(qty, p.unit)].join(", ")}</span>
            <span className="block truncate text-lg font-extrabold tabular-nums">{variant ? rupees(variant.price) : p.name}</span>
          </p>
          <button type="submit" form="buy" className="btn btn-red">
            Add to cart
          </button>
        </div>
      )}
    </>
  );
}

/** Real radio buttons, so arrow keys work. A typed length that isn't on a button leaves none of them marked. `joined` is the popup's one-row bar. */
function Picker({ option: o, value, shown, onPick, joined }: { option: Option; value: string; shown?: string; onPick: (v: string) => void; joined: boolean }) {
  const fact = o.facts?.[o.values.indexOf(value)];
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-[15px] text-ink-2">
        {o.name}: <b className="font-semibold text-ink tabular-nums">{shown ?? (fact ? `${value}, ${fact}` : value)}</b>
      </legend>
      <div className={o.swatches ? "-ml-1 flex gap-1" : joined ? "grid auto-cols-fr grid-flow-col gap-1 rounded-2xl border border-line bg-page p-1" : "flex flex-wrap gap-2"}>
        {o.values.map((v, i) => {
          const radio = <input type="radio" name={o.name} value={v} aria-label={v} checked={v === value} onChange={() => onPick(v)} className="sr-only" />;
          return o.swatches ? (
            <label key={v} title={v} className={`relative grid size-11 cursor-pointer place-items-center rounded-full border-2 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ink ${v === value ? "border-ink" : "border-transparent hover:border-line-strong"}`}>
              {radio}
              <span className="size-8 rounded-full border border-white/30" style={{ backgroundColor: o.swatches[i] }} />
            </label>
          ) : !joined ? (
            <label key={v} className={`relative grid h-11 min-w-16 cursor-pointer place-items-center rounded-control border px-4 text-[15px] font-semibold transition-[border-color,color,box-shadow] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${v === value ? "border-ink text-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line-strong text-ink-2 hover:border-ink hover:text-ink"}`}>
              {radio}
              {v}
            </label>
          ) : (
            <label key={v} className={`relative grid h-11 cursor-pointer place-items-center rounded-control px-1 text-center text-[15px] leading-tight font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ink ${v === value ? "text-page" : "text-ink-2 hover:text-ink"}`}>
              {radio}
              {v === value && <m.span layoutId={`marker-${o.name}`} transition={{ type: "spring", stiffness: 420, damping: 38 }} className="absolute inset-0 rounded-control bg-ink" />}
              <span className="relative">{v}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
