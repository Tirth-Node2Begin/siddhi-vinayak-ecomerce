import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type CardProps = ComponentProps<"div"> & {
  /** The one charcoal card of a screen. */
  inverse?: boolean;
  /** For another element, e.g. `<Card asChild><Link>…</Link></Card>` when the whole card is a link. */
  asChild?: boolean;
};

export function Card({ inverse, asChild, className, ...props }: CardProps) {
  const Element = asChild ? Slot.Root : "div";
  return (
    <Element
      {...props}
      className={cn(
        "rounded-card border border-border bg-bg p-4 transition md:p-5 [a&]:hover:bg-bg-subtle",
        // its focus ring is white, so it goes inside: on the light ground nobody would see it
        inverse && "inverse -outline-offset-4",
        className,
      )}
    />
  );
}

export function CardTitle({ className, ...props }: ComponentProps<"h2">) {
  return <h2 {...props} className={cn("text-lg leading-6 font-semibold", className)} />;
}
