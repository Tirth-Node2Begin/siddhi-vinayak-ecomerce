import type { ComponentProps, MouseEvent } from "react";
import { cn } from "@/lib/cn";

// When to use which: docs/frontend.md §8.4
const VARIANTS = {
  action: "bg-action text-bg hover:bg-action-hover active:bg-action-pressed", // store main button
  "crm-action": "bg-crm-action text-bg hover:bg-crm-action-hover active:brightness-90", // CRM main button
  secondary: "bg-control text-text hover:bg-control-hover active:brightness-90",
  ghost: "text-text hover:bg-bg-muted active:brightness-90",
  danger: "bg-danger text-bg hover:bg-danger-hover active:brightness-90", // CRM only, always followed by a confirmation
};

// `busy` takes the room of the spinner and its gap out of the padding, so the width stays the same
const SIZES = {
  md: { button: "min-h-11 gap-2 px-5", busy: "px-2", spinner: "size-4" },
  // for table rows and card headers; as tall as the others when a finger is used
  sm: { button: "min-h-9 gap-1.5 px-4 pointer-coarse:min-h-11", busy: "px-1.5", spinner: "size-3.5" },
  // secondary on the grey ground, ghost on a card
  icon: { button: "size-11 px-0", busy: "", spinner: "size-4" },
};

type Look = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES };

/** For a link that looks like a button: `<Link className={buttonClass({ variant: "crm-action" })}>` */
export const buttonClass = ({ variant = "secondary", size = "md" }: Look = {}) =>
  cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-control text-sm font-semibold transition",
    "disabled:cursor-not-allowed disabled:opacity-60",
    VARIANTS[variant],
    SIZES[size].button,
  );

/** For a ghost button on a `bg-muted` row, where its usual hover can't be seen */
export const ON_ROW = "hover:bg-bg-selected";

type Props = ComponentProps<"button"> & Look & { loading?: boolean };

function swallow(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

/** Off with a reason: `<Tooltip label="Needs permission: Change prices"><Button aria-disabled>`. */
export function Button({ variant, size = "md", loading = false, className, children, ...props }: Props) {
  // aria-disabled, because `disabled` drops the keyboard focus and shows no tooltip
  const off = loading || String(props["aria-disabled"]) === "true";
  return (
    <button
      type="button"
      {...props}
      {...(off && { "aria-disabled": true, onClick: swallow })}
      aria-busy={loading || undefined}
      className={cn(
        buttonClass({ variant, size }),
        off && "cursor-not-allowed",
        off && (loading ? SIZES[size].busy : "opacity-60"),
        className,
      )}
    >
      {loading && (
        <span
          aria-hidden
          className={cn(
            "shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-pulse",
            SIZES[size].spinner,
          )}
        />
      )}
      {!(loading && size === "icon") && children}
    </button>
  );
}
