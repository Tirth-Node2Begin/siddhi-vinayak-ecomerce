"use client";

import { DropdownMenu as Radix } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type MenuProps = { trigger: ReactNode; align?: "start" | "end"; children: ReactNode };

/** The charcoal menu behind a button: "⋯" in a row, the profile. */
export function Menu({ trigger, align = "end", children }: MenuProps) {
  return (
    <Radix.Root>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align={align}
          sideOffset={6}
          collisionPadding={16}
          className="inverse z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-52 animate-float overflow-y-auto rounded-field bg-bg p-1.5 text-text shadow-float"
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

type ItemProps = ComponentProps<typeof Radix.Item> & { danger?: boolean };

/** `onSelect` for an action, or `asChild` around a `<Link>`. */
export function MenuItem({ danger, className, ...props }: ItemProps) {
  return (
    <Radix.Item
      {...props}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-field px-3 text-[15px]/5 -outline-offset-2 select-none",
        "data-disabled:cursor-not-allowed data-disabled:opacity-60 data-highlighted:bg-bg-muted",
        danger && "text-danger",
        className,
      )}
    />
  );
}

/** Text that can't be chosen, e.g. the name and role above the profile menu. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return <Radix.Label className="px-3 py-2 text-sm text-text-secondary">{children}</Radix.Label>;
}

export function MenuSeparator() {
  return <Radix.Separator className="my-1.5 h-px bg-border" />;
}
