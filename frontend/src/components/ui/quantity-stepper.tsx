"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useState, type ComponentProps } from "react";
import { Tooltip } from "./tooltip";

type Props = Pick<ComponentProps<"input">, "id" | "aria-describedby" | "aria-invalid"> & {
  /** What is counted, for screen readers: "Quantity of Polycab wire 1.5 mm". */
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Why it stops at `max`: "Only 12 in stock". */
  limitText?: string;
};

// `after` lets a finger hit the edge of the pill too, which makes the button 44 px high
const BUTTON =
  "relative grid h-full w-11 cursor-pointer place-items-center rounded-control transition -outline-offset-2 after:absolute after:inset-x-0 after:-inset-y-px hover:bg-bg-muted active:bg-bg-selected aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

/** Minus, number, plus. Whole numbers only. Adapted from Kokonut UI "cart-button" (MIT, see THIRD-PARTY.md). */
export function QuantityStepper({
  label,
  value,
  onValueChange,
  min = 1,
  max = 9999,
  limitText = `At most ${max}`,
  ...control
}: Props) {
  /** What is in the field while someone types. It can be empty, the value can't. */
  const [draft, setDraft] = useState<string | null>(null);
  const [limited, setLimited] = useState(false);

  useEffect(() => {
    if (!limited) return;
    const timer = setTimeout(() => setLimited(false), 3000);
    return () => clearTimeout(timer);
  }, [limited]);

  function change(next: number) {
    setLimited(next > max);
    const allowed = Math.min(max, Math.max(min, next));
    if (allowed !== value) onValueChange(allowed);
  }

  function step(by: number) {
    setDraft(null);
    change(value + by);
  }

  function type(text: string) {
    const digits = text.replace(/[,\s]/g, "");
    if (/\D/.test(digits)) return; // "12.5" must not become 125
    const next = Number(digits);
    setDraft(next > max ? String(max) : digits);
    if (digits && next >= min) change(next);
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="flex h-11 w-fit items-center rounded-control border border-transparent bg-control has-aria-invalid:border-danger has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus"
    >
      <button
        type="button"
        aria-label="One less"
        aria-disabled={value <= min}
        onClick={() => step(-1)}
        className={BUTTON}
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <input
        {...control}
        role="spinbutton"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        inputMode="numeric"
        autoComplete="off"
        value={draft ?? value}
        onChange={(event) => type(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          step(event.key === "ArrowUp" ? 1 : -1);
        }}
        className="h-full w-12 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
      />
      {/* At the limit + looks off, but pressing it still says why */}
      <Tooltip label={value >= max ? limitText : ""} open={limited}>
        <button
          type="button"
          aria-label="One more"
          aria-disabled={value >= max}
          onClick={() => step(1)}
          className={BUTTON}
        >
          <Plus aria-hidden className="size-4" />
        </button>
      </Tooltip>
      <span role="status" className="sr-only">
        {limited && limitText}
      </span>
    </div>
  );
}
