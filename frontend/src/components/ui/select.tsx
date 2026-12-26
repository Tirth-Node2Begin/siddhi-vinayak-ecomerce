"use client";

import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { Select as Radix } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { fieldClass } from "./field";

type Props = Omit<ComponentProps<typeof Radix.Trigger>, "value" | "children"> & {
  /** "" shows the placeholder. */
  value: string;
  onValueChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
};

const SCROLL = "flex h-7 items-center justify-center text-text-secondary";

/** The other attributes go to the button, so it works inside a Field. Without one it needs an aria-label. */
export function Select({ value, onValueChange, options, placeholder, disabled, className, ...props }: Props) {
  return (
    <Radix.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <Radix.Trigger
        {...props}
        className={cn(
          fieldClass,
          "flex cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed data-placeholder:text-text-muted",
          className,
        )}
      >
        <span className="truncate">
          <Radix.Value placeholder={placeholder} />
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-text-secondary" />
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          position="popper"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) animate-float overflow-hidden rounded-field border-border bg-bg dark:border shadow-float"
        >
          <Radix.ScrollUpButton className={SCROLL}>
            <ChevronUp aria-hidden className="size-4" />
          </Radix.ScrollUpButton>
          <Radix.Viewport className="p-1.5">
            {options.map((option) => (
              <Radix.Item
                key={option.value}
                value={option.value}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-field px-3 text-[15px]/5 -outline-offset-2 select-none data-highlighted:bg-bg-muted data-[state=checked]:font-semibold"
              >
                <Radix.ItemText>{option.label}</Radix.ItemText>
                <Radix.ItemIndicator>
                  <Check aria-hidden className="size-4" />
                </Radix.ItemIndicator>
              </Radix.Item>
            ))}
          </Radix.Viewport>
          <Radix.ScrollDownButton className={SCROLL}>
            <ChevronDown aria-hidden className="size-4" />
          </Radix.ScrollDownButton>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
