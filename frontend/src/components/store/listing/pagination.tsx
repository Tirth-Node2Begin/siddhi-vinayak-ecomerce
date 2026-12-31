import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/cn";
import { listingChange, toSearchString, type ListingQuery } from "@/shared/schemas/listing";

/** 1 … 4 5 6 … 12 */
function pageList(page: number, count: number): (number | "gap")[] {
  const pages = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

const cell = "grid h-11 min-w-11 place-items-center rounded-control px-3 text-[15px] font-semibold transition-colors";

export function Pagination({ basePath, query, page, pageCount }: { basePath: string; query: ListingQuery; page: number; pageCount: number }) {
  if (pageCount <= 1) return null;
  const href = (p: number) => `${basePath}${toSearchString(listingChange.page(query, p))}`;
  return (
    <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-1.5">
      {page > 1 ? (
        <Link href={href(page - 1)} className={cn(cell, "text-grey-700 hover:bg-grey-100")} aria-label="Previous page">
          <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden />
        </Link>
      ) : (
        <span className={cn(cell, "text-grey-300")} aria-hidden>
          <ChevronLeft className="size-5" strokeWidth={1.75} />
        </span>
      )}
      {pageList(page, pageCount).map((p, i) =>
        p === "gap" ? (
          <span key={`gap-${i}`} className="px-1 text-grey-400" aria-hidden>
            …
          </span>
        ) : p === page ? (
          <span key={p} aria-current="page" className={cn(cell, "bg-grey-900 text-grey-0 tabular")}>
            {p}
          </span>
        ) : (
          <Link key={p} href={href(p)} className={cn(cell, "text-grey-700 tabular hover:bg-grey-100")} aria-label={`Page ${p}`}>
            {p}
          </Link>
        ),
      )}
      {page < pageCount ? (
        <Link href={href(page + 1)} className={cn(cell, "text-grey-700 hover:bg-grey-100")} aria-label="Next page">
          <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden />
        </Link>
      ) : (
        <span className={cn(cell, "text-grey-300")} aria-hidden>
          <ChevronRight className="size-5" strokeWidth={1.75} />
        </span>
      )}
    </nav>
  );
}
