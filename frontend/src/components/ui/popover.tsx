"use client";

import { Popover as Radix } from "radix-ui";
import type { ReactNode } from "react";

type Props = {
  trigger: ReactNode;
  /** What screen readers call it, e.g. "Needs attention". */
  label: string;
  /** Only when something inside has to close it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
};

/** A small white card behind a button: the bell, the date range. */
export function Popover({ trigger, label, open, onOpenChange, children }: Props) {
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          aria-label={label}
          align="end"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 max-h-(--radix-popover-content-available-height) w-80 max-w-(--radix-popover-content-available-width) animate-float overflow-y-auto on-card rounded-card border-border bg-bg dark:border p-4 shadow-float"
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
