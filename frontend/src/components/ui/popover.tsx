"use client";

import { Popover as Radix } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = {
  trigger: ReactNode;
  /** What screen readers call it, e.g. "Needs attention". */
  label: string;
  /** Only when something inside has to close it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** `preventDefault()` keeps it open, for a click on something that belongs to it. */
  onInteractOutside?: ComponentProps<typeof Radix.Content>["onInteractOutside"];
  className?: string;
  children: ReactNode;
};

/** A small white card behind a button: the bell, the filters. */
export function Popover({ trigger, label, open, onOpenChange, onInteractOutside, className, children }: Props) {
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          aria-label={label}
          align="end"
          sideOffset={6}
          collisionPadding={16}
          onInteractOutside={onInteractOutside}
          // back to the button, unless the focus is already in something that opened meanwhile
          onCloseAutoFocus={(event) => document.activeElement !== document.body && event.preventDefault()}
          className={cn(
            "z-50 max-h-(--radix-popover-content-available-height) w-80 max-w-(--radix-popover-content-available-width) animate-float overflow-y-auto on-card rounded-card border-border bg-bg dark:border p-4 shadow-float",
            className,
          )}
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
