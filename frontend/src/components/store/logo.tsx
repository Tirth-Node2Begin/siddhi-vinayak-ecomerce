import Link from "next/link";

import { cn } from "@/lib/cn";

/**
 * Placeholder brand mark until the client's logo file arrives (info.md Q11):
 * a logo-red tile with a lightning bolt, the name, and "Power Solutions".
 */
export function Logo({ inverse = false, className }: { inverse?: boolean; className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Siddhi Vinayak Power Solutions, home"
      className={cn("flex flex-none items-center gap-3 rounded-tag", inverse && "on-dark", className)}
    >
      <span className="grid size-9 place-items-center rounded-control bg-red-600 text-white sm:size-10">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-[22px]">
          <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
        </svg>
      </span>
      <span className="leading-none">
        <b className={cn("block text-[19px] font-extrabold tracking-[-0.02em]", inverse ? "text-white" : "text-grey-900")}>
          Siddhi Vinayak
        </b>
        <small className={cn("mt-[3px] hidden text-[10.5px] font-semibold tracking-[0.14em] sm:block", inverse ? "text-grey-300" : "text-grey-500")}>
          POWER SOLUTIONS
        </small>
      </span>
    </Link>
  );
}
