"use client";

import { useRef } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/cn";

export type PickerOption = { id: string; label: string; swatch?: string; unavailable?: boolean };

/**
 * Variant picker: option chips (wattage, sweep, size) or colour swatches as a
 * radio group with arrow-key support. Unavailable options look crossed out
 * but can still be picked, so the buyer sees "Out of stock" (frontend.md §6.3).
 * More than 6 options turn into a select.
 */
export function OptionPicker({
  name,
  options,
  selected,
  onSelect,
  size = "sm",
}: {
  name: string;
  options: PickerOption[];
  selected: number;
  onSelect: (i: number) => void;
  size?: "sm" | "lg";
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const lg = size === "lg";

  if (options.length > 6) {
    return (
      <label className="relative block">
        <span className="sr-only">{name}</span>
        <select
          value={selected}
          onChange={(e) => onSelect(Number(e.target.value))}
          className="h-12 w-full appearance-none rounded-control border border-border-input bg-surface pr-10 pl-3.5 text-[15px] font-semibold focus:border-grey-900 focus:outline-none"
        >
          {options.map((o, i) => (
            <option key={o.id} value={i}>
              {o.label}
              {o.unavailable ? " (out of stock)" : ""}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-4 right-3.5 size-4 text-grey-500" strokeWidth={2} aria-hidden />
      </label>
    );
  }

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = (i + delta + options.length) % options.length;
    onSelect(next);
    refs.current[next]?.focus();
  };
  const swatches = options.every((o) => o.swatch);

  return (
    <div role="radiogroup" aria-label={name} className={cn("flex flex-wrap", swatches ? "gap-1" : lg ? "gap-2" : "gap-1.5")}>
      {options.map((o, i) => {
        const on = i === selected;
        const common = {
          ref: (el: HTMLButtonElement | null) => {
            refs.current[i] = el;
          },
          type: "button" as const,
          role: "radio",
          "aria-checked": on,
          tabIndex: on ? 0 : -1,
          onClick: () => onSelect(i),
          onKeyDown: (e: React.KeyboardEvent) => onKeyDown(e, i),
        };
        return swatches ? (
          <button
            key={o.id}
            {...common}
            aria-label={o.unavailable ? `${o.label}, out of stock` : o.label}
            title={o.label}
            className={cn("grid place-items-center rounded-full", lg ? "size-11" : "size-9")}
          >
            <span
              className={cn(
                "relative rounded-full shadow-[inset_0_0_0_2px_#fff,0_0_0_1px_var(--color-grey-300)] transition-shadow",
                lg ? "size-8" : "size-[22px]",
                on && "shadow-[inset_0_0_0_2px_#fff,0_0_0_2px_var(--color-grey-900)]",
                o.unavailable && "opacity-45",
              )}
              style={{ backgroundColor: o.swatch }}
            />
          </button>
        ) : (
          <button
            key={o.id}
            {...common}
            aria-label={o.unavailable ? `${o.label}, out of stock` : undefined}
            className={cn(
              "rounded-[7px] font-semibold text-grey-700 shadow-[inset_0_0_0_1px_var(--color-border)] transition-[box-shadow,color] duration-200 hover:text-grey-900",
              lg ? "h-11 min-w-16 px-4 text-[15px]" : "h-9 px-2.5 text-[13px] max-sm:h-[34px] max-sm:px-2 max-sm:text-xs",
              on && "text-grey-900 shadow-[inset_0_0_0_1.5px_var(--color-grey-900)]",
              o.unavailable && "text-grey-500 line-through decoration-grey-400",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
