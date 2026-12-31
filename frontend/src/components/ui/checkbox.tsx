"use client";

import { Check } from "lucide-react";
import { Checkbox as Radix } from "radix-ui";
import { useId, type ReactNode } from "react";

type Props = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  /** One more line about what it does. */
  description?: string;
  disabled?: boolean;
};

/** The whole row can be pressed. Its hover colour reaches 12 px outside, so the box lines up with the fields. */
export function Checkbox({ checked, onCheckedChange, children, description, disabled }: Props) {
  const id = useId();
  return (
    <label className="-mx-3 flex min-h-11 cursor-pointer gap-3 rounded-field px-3 py-2.5 text-base/6 transition hover:bg-bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <Radix.Root
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next === true)}
        disabled={disabled}
        aria-labelledby={`${id}-label`}
        aria-describedby={description && `${id}-description`}
        className="mt-0.5 grid size-5 shrink-0 cursor-[inherit] place-items-center rounded-[6px] border border-border-input bg-bg transition data-[state=checked]:border-crm-action data-[state=checked]:bg-crm-action"
      >
        <Radix.Indicator>
          <Check aria-hidden strokeWidth={3} className="size-3.5 text-bg" />
        </Radix.Indicator>
      </Radix.Root>
      <span className="flex flex-col">
        <span id={`${id}-label`}>{children}</span>
        {description && (
          <span id={`${id}-description`} className="text-sm text-text-muted">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
