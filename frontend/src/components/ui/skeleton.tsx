import { cn } from "@/lib/cn";

/** A grey bar in the size of what is still loading. It stands still: only the loader repeats (docs/crm-style.md §9). */
export function Skeleton({ className }: { className: string }) {
  return <span aria-hidden className={cn("block rounded-field bg-bg-selected", className)} />;
}
