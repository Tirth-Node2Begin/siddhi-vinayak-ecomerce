"use client";

import { Check } from "lucide-react";
import * as m from "motion/react-m";
import { useState, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";

// Adapted from Kokonut UI "particle-button" (MIT, see THIRD-PARTY.md).
// Twelve chips along the top edge: the outer ones fly further aside, and neighbours reach different heights.
const CHIPS = Array.from({ length: 12 }, (_, index) => {
  const side = (index - 5.5) / 5.5; // -1 at the left end, 1 at the right
  const top = -24 - ((index * 5) % 7) * 4;
  return { left: `${50 + side * 44}%`, x: side * 36, y: [0, top, top + 12], rotate: 60 + side * 200 };
});

const LABEL = "col-start-1 row-start-1 flex items-center gap-2 transition-opacity duration-200";

type Props = Omit<ComponentProps<typeof Button>, "variant" | "size"> & {
  /** The server said yes. Keep the button on the screen for a moment, or nobody sees the burst. */
  done: boolean;
  doneLabel: string;
};

/** Only for Approve retailer, Mark as delivered and Record payment received (docs/crm-style.md §7.1). */
export function SuccessButton({ done, doneLabel, className, children, ...props }: Props) {
  // something that was already done when the page opened gets no burst
  const [armed, setArmed] = useState(!done);
  if (!done && !armed) setArmed(true);

  return (
    <Button
      {...props}
      variant="crm-action"
      aria-disabled={done || props["aria-disabled"]}
      className={cn("relative", done && "cursor-default opacity-100", className)}
    >
      {/* both labels share one cell, so the button keeps its width */}
      <span className="grid place-items-center">
        <span aria-hidden={done} className={cn(LABEL, done && "opacity-0")}>
          {children}
        </span>
        <span aria-hidden={!done} className={cn(LABEL, !done && "opacity-0")}>
          <Check aria-hidden className="size-4" />
          {doneLabel}
        </span>
      </span>
      {done && armed && (
        <span aria-hidden className="pointer-events-none absolute inset-0 motion-reduce:hidden">
          {CHIPS.map(({ left, ...flight }) => (
            <m.span
              key={left}
              style={{ left }}
              className="absolute top-0 h-2 w-1 bg-crm-action"
              animate={{ ...flight, opacity: [1, 1, 0] }}
              transition={{ duration: 0.6, ease: [0.2, 0, 0, 1], times: [0, 0.6, 1] }}
            />
          ))}
        </span>
      )}
    </Button>
  );
}
