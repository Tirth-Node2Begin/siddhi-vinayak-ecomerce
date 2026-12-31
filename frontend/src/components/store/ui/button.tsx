import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/cn";

/**
 * Button variants follow the colour rules (docs/color-theme.md §3):
 * - action: the ONE red main button in view on the store
 * - crm-action: charcoal main button in the CRM
 * - danger: CRM destructive actions, always followed by a confirmation
 */
export const buttonVariants = cva(
  [
    "group/btn inline-flex shrink-0 items-center justify-center gap-2.5 font-bold whitespace-nowrap select-none",
    "rounded-control transition-[background-color,color,box-shadow,transform] duration-200 ease-brand",
    "disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55",
    "[&_svg]:size-[19px] [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        action: "bg-action text-white shadow-cta hover:bg-action-hover active:bg-action-pressed",
        "crm-action": "bg-crm-action text-white hover:bg-crm-action-hover",
        dark: "bg-grey-900 text-grey-0 hover:bg-grey-800",
        outline: "bg-surface text-grey-900 shadow-[inset_0_0_0_1.5px_var(--color-grey-900)] hover:bg-grey-900 hover:text-grey-0",
        secondary: "bg-surface text-grey-900 shadow-[inset_0_0_0_1px_var(--color-border-input)] hover:bg-grey-50",
        "brand-outline":
          "text-red-600 shadow-[inset_0_0_0_1.5px_var(--color-red-600)] hover:bg-red-600 hover:text-white",
        ghost: "text-grey-900 hover:bg-grey-50",
        white: "bg-white text-grey-900 hover:bg-grey-100",
        "ghost-inverse":
          "on-dark text-white shadow-[inset_0_0_0_1.5px_rgb(255_255_255/0.55)] hover:bg-white/[0.06] hover:shadow-[inset_0_0_0_1.5px_#fff]",
        danger: "bg-danger text-white hover:bg-red-800",
        success: "bg-success text-grey-0",
      },
      size: {
        sm: "h-10 px-4 text-sm",
        md: "h-[46px] px-5 text-[15px]",
        lg: "h-[52px] px-[26px] text-[15.5px]",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "action", size: "lg" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  type,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      {...props}
      className={cn(buttonVariants({ variant, size }), className)}
      aria-busy={loading || undefined}
      {...(!asChild && { type: type ?? "button", disabled: disabled || loading })}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <LoaderCircle className="animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
}

/** Arrow that nudges right when its button or link is hovered. */
export function ArrowNudge({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn(
        "transition-transform duration-300 ease-brand group-hover/btn:translate-x-1 group-hover/link:translate-x-1",
        className,
      )}
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
