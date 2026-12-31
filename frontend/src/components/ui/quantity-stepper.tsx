"use client";

import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/cn";

/** − [ 12 ] + with a typeable number, clamped to min…max. */
export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  label,
  className,
}: {
  value: number;
  /** Receives a number or an updater, like a React state setter, so fast taps all count. */
  onChange: (next: number | ((prev: number) => number)) => void;
  min?: number;
  max: number;
  label: string;
  className?: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? Math.trunc(n) : min));
  const btn =
    "grid size-11 place-items-center rounded-tag text-grey-700 transition-colors hover:bg-grey-100 disabled:pointer-events-none disabled:text-grey-300";
  return (
    <div role="group" aria-label={label} className={cn("inline-flex h-[52px] items-center rounded-control border border-border-input bg-surface px-1", className)}>
      <button type="button" className={btn} aria-label="Decrease quantity" disabled={value <= min} onClick={() => onChange((v) => clamp(Math.min(v, max) - 1))}>
        <Minus className="size-4" strokeWidth={2} aria-hidden />
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label="Quantity"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
        className="w-12 [appearance:textfield] bg-transparent text-center text-[16px] font-bold tabular focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button type="button" className={btn} aria-label="Increase quantity" disabled={value >= max} onClick={() => onChange((v) => clamp(Math.min(v, max) + 1))}>
        <Plus className="size-4" strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}
