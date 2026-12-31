"use client";

import { Switch as Radix } from "radix-ui";
import { useId, type ReactNode } from "react";

type Props = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  /** One more line about what it does. */
  description?: string;
  disabled?: boolean;
};

/** For something that is on or off. The whole row can be pressed, as with a Checkbox. */
export function Switch({ checked, onCheckedChange, children, description, disabled }: Props) {
  const id = useId();
  return (
    <label className="-mx-3 flex min-h-11 cursor-pointer items-start justify-between gap-4 rounded-field px-3 py-2.5 text-base/6 transition hover:bg-bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <span className="flex flex-col">
        <span id={`${id}-label`}>{children}</span>
        {description && (
          <span id={`${id}-description`} className="text-sm text-text-muted">
            {description}
          </span>
        )}
      </span>
      <Radix.Root
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-labelledby={`${id}-label`}
        aria-describedby={description && `${id}-description`}
        className="flex h-6 w-10 shrink-0 cursor-[inherit] items-center rounded-full bg-border-input p-0.5 transition data-[state=checked]:bg-crm-action"
      >
        <Radix.Thumb className="size-5 rounded-full bg-bg transition data-[state=checked]:translate-x-4" />
      </Radix.Root>
    </label>
  );
}
