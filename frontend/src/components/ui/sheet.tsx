"use client";

import * as React from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";

import { cn } from "@/lib/cn";

/** Side or bottom sheet on Radix Dialog: focus trap, Esc, focus return. */
export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetClose = Dialog.Close;

const sideClasses = {
  top: "inset-x-0 top-0 max-h-[86svh] rounded-b-panel data-[state=open]:animate-sheet-in-top data-[state=closed]:animate-sheet-out-top",
  right:
    "inset-y-0 right-0 h-full w-[min(440px,100vw)] data-[state=open]:animate-sheet-in-right data-[state=closed]:animate-sheet-out-right",
  left: "inset-y-0 left-0 h-full w-[min(360px,88vw)] data-[state=open]:animate-sheet-in-left data-[state=closed]:animate-sheet-out-left",
  bottom:
    "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-band data-[state=open]:animate-sheet-in-bottom data-[state=closed]:animate-sheet-out-bottom",
} as const;

type SheetContentProps = React.ComponentProps<typeof Dialog.Content> & {
  side?: keyof typeof sideClasses;
  title: string;
  /** Charcoal surface, matching the store header. */
  dark?: boolean;
  /** Visually hide the title (it is still announced). */
  hideTitle?: boolean;
  description?: string;
  headerExtra?: React.ReactNode;
};

export function SheetContent({
  side = "right",
  title,
  dark,
  hideTitle,
  description,
  headerExtra,
  className,
  children,
  ...props
}: SheetContentProps) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/65 data-[state=closed]:animate-overlay-out data-[state=open]:animate-overlay-in" />
      <Dialog.Content
        {...props}
        className={cn(
          "fixed z-[71] flex flex-col bg-surface shadow-float outline-none",
          dark && "on-dark bg-grey-900 text-white",
          sideClasses[side],
          className,
        )}
        {...(!description && { "aria-describedby": undefined })}
      >
        <div className={cn("flex min-h-[68px] items-center justify-between gap-4 border-b border-border-soft px-5", dark && "border-white/10")}>
          <Dialog.Title className={cn("text-lg font-bold", hideTitle && "sr-only")}>{title}</Dialog.Title>
          {headerExtra}
          <Dialog.Close
            className={cn(
              "-mr-2 ml-auto grid size-11 place-items-center rounded-control text-grey-700 transition-colors hover:bg-grey-50",
              dark && "rounded-full text-grey-300 hover:bg-white/10",
            )}
            aria-label="Close"
          >
            <X className="size-5" strokeWidth={1.75} />
          </Dialog.Close>
        </div>
        {description && <Dialog.Description className="sr-only">{description}</Dialog.Description>}
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  );
}
