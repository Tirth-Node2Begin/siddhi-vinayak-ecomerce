import Image from "next/image";
import Link from "next/link";

import { cn } from "@/lib/cn";

export function Logo({ inverse = false, className }: { inverse?: boolean; className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Siddhi Vinayak Power Solutions, home"
      className={cn("flex flex-none items-center gap-3 rounded-tag", inverse && "on-dark", className)}
    >
      <Image
        src="/images/siddhi-vinayak.webp"
        alt=""
        width={40}
        height={40}
        unoptimized
        className="size-9 shrink-0 rounded-full sm:size-10"
      />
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
