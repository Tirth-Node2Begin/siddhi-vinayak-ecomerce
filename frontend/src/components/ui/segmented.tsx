"use client";

import { RadioGroup as Radix } from "radix-ui";

type Props<T extends string> = {
  /** What is being chosen, for screen readers: "Period". */
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
};

/** Two to four choices side by side, e.g. Week · Month · Year. */
export function Segmented<T extends string>({ label, value, onValueChange, options }: Props<T>) {
  return (
    <Radix.Root
      aria-label={label}
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className="flex h-11 w-fit shrink-0 rounded-control border border-border bg-bg"
    >
      {options.map((option) => (
        <Radix.Item
          key={option.value}
          value={option.value}
          // the button is 44 px high for fingers, `after` adds the edges; the pill inside it is what you see
          className="group relative flex cursor-pointer items-center p-1 outline-none after:absolute after:inset-x-0 after:-inset-y-px"
        >
          <span className="flex h-full items-center rounded-control px-4 text-sm font-semibold text-text-secondary transition group-hover:bg-bg-muted group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-focus group-data-[state=checked]:bg-crm-action group-data-[state=checked]:text-bg">
            {option.label}
          </span>
        </Radix.Item>
      ))}
    </Radix.Root>
  );
}
