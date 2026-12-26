"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { Toaster as Sonner, toast as sonner } from "sonner";
import { Button } from "./button";
import { Tooltip } from "./tooltip";

const shown = new Set<string | number>();

function show(message: string, error?: { reference?: string }) {
  const id = sonner.custom(
    (id) => (
      // a dialog turns off the pointer for the rest of the page, but not for a toast
      <div className="inverse pointer-events-auto flex min-h-14 items-center gap-3 rounded-field border border-border bg-bg px-4 py-1.5 text-sm text-text shadow-float">
        {error ? (
          <CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />
        ) : (
          <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
        )}
        <p className="flex-1 py-1.5">
          {message}
          {error?.reference && (
            <span className="block text-xs text-text-secondary">
              Reference <span className="font-mono">{error.reference}</span>
            </span>
          )}
        </p>
        {error && (
          <Tooltip label="Close">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close"
              className="-mr-2.5"
              onClick={() => sonner.dismiss(id)}
            >
              <X aria-hidden className="size-5" />
            </Button>
          </Tooltip>
        )}
      </div>
    ),
    { duration: error ? Infinity : 5000 },
  );
  if (!error) shown.add(id);
}

/** When a dialog opens: on phones they would lie on its buttons. Errors stay. */
export function dismissSuccessToasts() {
  shown.forEach((id) => sonner.dismiss(id));
  shown.clear();
}

/** Says what just happened: `toast.success("Order SV-000318 marked as packed.")` */
export const toast = {
  success: (message: string) => show(message),
  /** Stays until it is closed. `reference` is the number the server sent with the error. */
  error: (message: string, reference?: string) => show(message, { reference }),
};

/** Once, in the layout. */
export function Toaster() {
  // on phones above the buttons at the bottom of the screen (PageHeader), if the page has them
  return (
    <Sonner
      className="max-md:in-[body:has([data-bottom-bar])]:bottom-23!"
      position="bottom-right"
      offset={24}
      mobileOffset={16}
      gap={12}
      expand
      style={{ zIndex: 60 }}
    />
  );
}
