"use client";

import { Heart, Minus, Plus } from "lucide-react";
import * as m from "motion/react-m";
import Image from "next/image";
import { useState } from "react";

import { amount, type Unit, unitName } from "@/data/store";
import { toggleSaved, useStore } from "@/lib/cart";
import { useCatalogue } from "@/lib/catalogue-context";
import { MAX_QTY } from "@/lib/order-status";

export function Thumb({ id, className = "size-16" }: { id: string; className?: string }) {
  const p = useCatalogue().product(id);
  return <span className={`relative block flex-none overflow-clip bg-raised ${className}`}>{p && <Image src={p.image} alt="" fill sizes="200px" className="object-cover" />}</span>;
}

/** Buttons for small changes, typing for "500". */
export function Stepper({ value, onChange, label, unit, max = MAX_QTY, className = "rounded-full" }: { value: number; onChange: (n: number) => void; label: string; unit?: Unit; max?: number; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const button = "grid size-11 place-items-center rounded-full text-ink-2 transition-colors hover:bg-raised hover:text-ink disabled:opacity-35";
  return (
    <div role="group" aria-label={`Quantity of ${label}`} className={`inline-flex items-center border border-line-strong ${className}`}>
      <button type="button" aria-label="One less" disabled={value <= 1} onClick={() => onChange(value - 1)} className={button}>
        <Minus size={16} strokeWidth={2} />
      </button>
      <input
        inputMode="numeric"
        aria-label={unit ? `Quantity in ${unit === "METRE" ? "metres" : unitName(2, unit)}` : "Quantity"}
        value={draft ?? value}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
          setDraft(digits);
          if (Number(digits) >= 1) onChange(Math.min(max, Number(digits)));
        }}
        onBlur={() => setDraft(null)}
        className="h-11 w-11 bg-transparent text-center font-bold tabular-nums outline-none focus-visible:underline focus-visible:underline-offset-4"
      />
      {unit && unit !== "PIECE" && <span data-unit className="-ml-1 text-sm text-ink-2">{unitName(value, unit)}</span>}
      <button type="button" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>
        <Plus size={16} strokeWidth={2} />
      </button>
    </div>
  );
}

export function SaveButton({ id, className = "" }: { id: string; className?: string }) {
  const saved = useStore().saved.includes(id);
  const { product } = useCatalogue();
  return (
    <m.button
      type="button"
      whileTap={{ scale: 0.82 }}
      aria-pressed={saved}
      aria-label={`Save ${product(id)?.name}`}
      onClick={() => toggleSaved(id)}
      className={`grid size-11 flex-none place-items-center rounded-full transition-colors ${saved ? "bg-red-600 text-white" : "bg-page/90 text-ink hover:bg-raised"} ${className}`}
    >
      <Heart size={18} strokeWidth={2} fill={saved ? "currentColor" : "none"} />
    </m.button>
  );
}

/** The deep red order slip used in the cart and at checkout. */
export function Slip({ title, items, children }: { title: string; items: { name: string; label?: string; qty: number; note: string; unit?: Unit }[]; children?: React.ReactNode }) {
  return (
    <div className="on-red rounded-band bg-red-900">
      <div className="p-6 pb-5">
        <h2 className="text-2xl font-bold tracking-[-0.035em]">{title}</h2>
        <ul data-lenis-prevent className="mt-4 max-h-[38svh] overflow-y-auto">
          {items.map((i, n) => (
            <li key={n} className="flex items-baseline gap-4 border-t border-line py-3 first:border-0">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{i.name}</span>
                {(i.label || i.note) && <span className="block text-sm break-words text-ink-2">{[i.label, i.note].filter(Boolean).join(", ")}</span>}
              </span>
              <span className="flex-none font-bold tabular-nums">{amount(i.qty, i.unit)}</span>
            </li>
          ))}
        </ul>
      </div>
      {children && (
        <>
          {/* The tear line, with a punched notch at each end that shows the white page. */}
          <div aria-hidden className="relative mx-5 border-t-2 border-dashed border-ink/45 before:absolute before:top-1/2 before:-left-8 before:size-6 before:-translate-y-1/2 before:rounded-full before:bg-white after:absolute after:top-1/2 after:-right-8 after:size-6 after:-translate-y-1/2 after:rounded-full after:bg-white" />
          <div className="p-6 pt-5">{children}</div>
        </>
      )}
    </div>
  );
}
