"use client";

import { X } from "lucide-react";
import { Dialog as Radix } from "radix-ui";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { dismissSuccessToasts } from "./toaster";
import { Tooltip } from "./tooltip";

type DialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
};

export const SHADE = "fixed inset-0 z-40 animate-float bg-bg-inverse/60 [--float-from:0,0]";

/** Radix gives the focus back only to its own trigger, and ours are opened from anywhere. Goes on Radix.Content. */
export function useReturnFocus() {
  const opener = useRef<HTMLElement>(null);
  return {
    onOpenAutoFocus() {
      const active = document.activeElement as HTMLElement | null;
      // a menu item is gone by the time the dialog closes, so remember the button of its menu
      const menuButton = active?.closest("[role=menu]")?.getAttribute("aria-labelledby");
      opener.current = menuButton ? document.getElementById(menuButton) : active;
    },
    onCloseAutoFocus(event: Event) {
      event.preventDefault();
      opener.current?.focus();
    },
  };
}

/** What Dialog and Sheet share: the shade, title, scrolling body, footer and Close. Pages use those two. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: DialogProps & { className: string }) {
  const returnFocus = useReturnFocus();
  useEffect(() => {
    if (open) dismissSuccessToasts();
  }, [open]);
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className={SHADE} />
        <Radix.Content
          {...returnFocus}
          {...(description ? {} : { "aria-describedby": undefined })}
          // closing a toast is not a click outside
          onPointerDownOutside={(event) => {
            if ((event.target as Element).closest("[data-sonner-toaster]")) event.preventDefault();
          }}
          className={cn("on-card fixed z-50 flex animate-float flex-col bg-bg text-text shadow-float", className)}
        >
          <div className="flex flex-col gap-1.5 p-5 pr-16">
            <Radix.Title className="text-lg leading-6 font-semibold">{title}</Radix.Title>
            {description && (
              <Radix.Description className="text-sm text-text-secondary">{description}</Radix.Description>
            )}
          </div>
          {children && (
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">{children}</div>
          )}
          {footer && <div className="flex flex-col-reverse gap-3 p-5 pt-1 sm:flex-row sm:justify-end">{footer}</div>}
          {/* last in the DOM, so the first field or "Go back" gets the focus when it opens */}
          <Tooltip label="Close">
            <Radix.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close" className="absolute top-2.5 right-2.5">
                <X aria-hidden className="size-5" />
              </Button>
            </Radix.Close>
          </Tooltip>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Footer: the way back first, then the action. */
export function Dialog(props: DialogProps) {
  return (
    <Modal
      {...props}
      className="top-1/2 left-1/2 max-h-[90dvh] w-[calc(100vw-2rem)] max-w-lg -translate-1/2 rounded-dialog"
    />
  );
}

type ConfirmDialogProps = Pick<DialogProps, "open" | "onOpenChange" | "title" | "children"> & {
  /** What will happen, e.g. "Stock for 3 items will be put back." */
  description: string;
  confirmLabel: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
};

export function ConfirmDialog({ confirmLabel, danger, loading, onConfirm, ...dialog }: ConfirmDialogProps) {
  return (
    <Dialog
      {...dialog}
      footer={
        <>
          <Button onClick={() => dialog.onOpenChange(false)} disabled={loading}>
            Go back
          </Button>
          <Button variant={danger ? "danger" : "crm-action"} loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
