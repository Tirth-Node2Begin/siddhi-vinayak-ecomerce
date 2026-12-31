"use client";

import { Tooltip as Radix } from "radix-ui";
import { useState, type ComponentProps } from "react";

type Props = Omit<ComponentProps<typeof Radix.Trigger>, "asChild"> & {
  /** "" shows nothing. */
  label: string;
  side?: ComponentProps<typeof Radix.Content>["side"];
  /** Shows it without the pointer, e.g. for a limit that was just reached. */
  open?: boolean;
};

/** Around one button. An icon button needs its own aria-label as well. */
export function Tooltip({ label, side = "top", open, ...props }: Props) {
  const [pointed, setPointed] = useState(false);
  return (
    <Radix.Provider delayDuration={300}>
      <Radix.Root open={label !== "" && (open || pointed)} onOpenChange={setPointed}>
        <Radix.Trigger
          {...props}
          asChild
          // not when a closing dialog hands the focus back after a mouse click
          onFocus={(event) => {
            if (!event.currentTarget.matches(":focus-visible")) event.preventDefault();
          }}
          // a phone has no pointer to hover with, so a tap on a button that is off gives the reason
          onPointerUp={(event) => {
            if (event.currentTarget.getAttribute("aria-disabled") === "true") setPointed(true);
          }}
        />
        {label && (
          <Radix.Portal>
            <Radix.Content
              side={side}
              sideOffset={6}
              collisionPadding={8}
              className="inverse z-50 max-w-72 animate-float rounded-field bg-bg px-3 py-2 text-sm text-text shadow-float"
            >
              {label}
            </Radix.Content>
          </Radix.Portal>
        )}
      </Radix.Root>
    </Radix.Provider>
  );
}
