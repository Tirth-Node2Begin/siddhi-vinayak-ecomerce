"use client";

import { Heart, Minus, Plus } from "lucide-react";
import * as m from "motion/react-m";
import Image from "next/image";
import { useState } from "react";

import { amount, PRODUCTS, type Unit, unitName } from "@/data/store";
import { toggleSaved, useStore } from "@/lib/cart";
import { MAX_QTY } from "@/lib/order-status";

export const productOf = (id: string) => PRODUCTS.find((p) => p.id === id);
/** What the buyer has to choose, e.g. "Type, size, colour". */
export const choicesOf = (id: string) => {
  const names = productOf(id)?.options?.map((o) => o.name).join(", ");
  return names && names[0] + names.slice(1).toLowerCase();
};

export function Thumb({ id, className = "size-16" }: { id: string; className?: string }) {
  const p = productOf(id);
  return <span className={`relative block flex-none overflow-clip bg-raised ${className}`}>{p && <Image src={p.image} alt="" fill sizes="200px" style={{ objectPosition: p.position }} className="object-cover" />}</span>;
}

/** Buttons for small changes, typing for "500". */
export function Stepper({ value, onChange, label, unit, max = MAX_QTY, className = "rounded-full" }: { value: number; onChange: (n: number) => void; label: string; unit?: Unit; max?: number; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const button = "grid size-11 place-items-center rounded-full text-ink-2 transition-colors hover:bg-white/10 hover:text-ink disabled:opacity-35";
  return (
    <div role="group" aria-label={`Quantity of ${label}`} className={`inline-flex items-center border border-line-strong ${className}`}>
      <button type="button" aria-label="One less" disabled={value <= 1} onClick={() => onChange(value - 1)} className={button}>
        <Minus size={16} strokeWidth={2} />
      </button>
      <input
        inputMode="numeric"
        aria-label={unit ? `Quantity in ${unitName(2, unit)}` : "Quantity"}
        value={draft ?? value}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
          setDraft(digits);
          if (Number(digits) >= 1) onChange(Math.min(max, Number(digits)));
        }}
        onBlur={() => setDraft(null)}
        className="h-11 w-11 bg-transparent text-center font-bold tabular-nums outline-none focus-visible:underline focus-visible:underline-offset-4"
      />
      {unit && <span data-unit className="-ml-1 text-sm text-ink-2">{unitName(value, unit)}</span>}
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>
        <Plus size={16} strokeWidth={2} />
      </button>
    </div>
  );
}

export function SaveButton({ id, className = "" }: { id: string; className?: string }) {
  const saved = useStore().saved.includes(id);
  return (
    <m.button
      type="button"
      whileTap={{ scale: 0.82 }}
      aria-pressed={saved}
      aria-label={`Save ${productOf(id)?.name}`}
      onClick={() => toggleSaved(id)}
      className={`grid size-11 flex-none place-items-center rounded-full transition-colors ${saved ? "bg-ink text-red-600" : "bg-page/85 text-ink hover:bg-ink hover:text-page"} ${className}`}
    >
      <Heart size={18} strokeWidth={2} fill={saved ? "currentColor" : "none"} />
    </m.button>
  );
}

/** The white order slip used in the cart, at checkout and on an order. */
export function Slip({ title, items, children }: { title: string; items: { id: string; name: string; qty: number; note: string; unit?: Unit }[]; children?: React.ReactNode }) {
  return (
    <div className="rounded-band bg-ink text-page">
      <div className="p-6 pb-5">
        <h2 className="text-2xl font-bold tracking-[-0.035em]">{title}</h2>
        <ul data-lenis-prevent className="mt-4 max-h-[38svh] overflow-y-auto">
          {items.map((i, n) => (
            <li key={n} className="flex items-baseline gap-4 border-t border-page/12 py-3 first:border-0">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{i.name}</span>
                {i.note && <span className="block text-sm break-words text-page/70">{i.note}</span>}
              </span>
              <span className="flex-none font-bold tabular-nums">{amount(i.qty, i.unit)}</span>
            </li>
          ))}
        </ul>
      </div>
      {children && (
        <>
          {/* The tear line, with a punched notch at each end. */}
          <div aria-hidden className="relative mx-5 border-t-2 border-dashed border-page/25 before:absolute before:top-1/2 before:-left-8 before:size-6 before:-translate-y-1/2 before:rounded-full before:bg-page after:absolute after:top-1/2 after:-right-8 after:size-6 after:-translate-y-1/2 after:rounded-full after:bg-page" />
          <div className="p-6 pt-5">{children}</div>
        </>
      )}
    </div>
  );
}
