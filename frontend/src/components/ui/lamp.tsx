import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const TONES = {
  success: "bg-success ring-success-bg", // nothing to do
  warning: "bg-warning ring-warning-bg", // someone is waiting on us
  danger: "bg-danger ring-danger-bg", // a problem
  neutral: "bg-text-muted ring-bg-muted", // still loading
};

/** Indicator lamp: a dot and the short sentence that says the same thing. */
export function Lamp({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className="flex items-start gap-2.5 text-sm text-text-secondary">
      <span aria-hidden className={cn("mx-0.75 my-1.25 size-2.5 shrink-0 rounded-full ring-3", TONES[tone])} />
      {children}
    </span>
  );
}
