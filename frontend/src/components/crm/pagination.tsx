import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type Props = { page: number; pageSize: number; total: number; onPage: (page: number) => void };

/** 1 … 4 5 6 … 13: both ends and the neighbours of the open page. 0 is a gap. */
export function pageNumbers(page: number, last: number) {
  const numbers = Array.from({ length: last }, (_, index) => index + 1);
  const shown = numbers.filter((n) => n === 1 || n === last || Math.abs(n - page) <= 1);
  return shown.flatMap((n, index) => {
    const skipped = index === 0 ? 0 : n - shown[index - 1] - 1;
    // a gap of one page is as wide as its number
    return skipped === 0 ? [n] : [skipped === 1 ? n - 1 : 0, n];
  });
}

/** "1–25 of 90" with the pages. One page needs no buttons. */
export function Pagination({ page, pageSize, total, onPage }: Props) {
  const last = Math.ceil(total / pageSize);
  const first = (page - 1) * pageSize + 1;
  // nothing there, or an old address with a page that is gone: the list says so
  if (first > total) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-sm text-text-secondary tabular-nums">
        {first}–{Math.min(page * pageSize, total)} of {total.toLocaleString("en-IN")}
      </p>
      {last > 1 && (
        <nav aria-label="Pages" className="flex items-center gap-1 max-md:w-full max-md:justify-between">
          <Button onClick={() => onPage(page - 1)} aria-disabled={page <= 1} className="px-4">
            <ChevronLeft aria-hidden className="size-4" />
            Previous
          </Button>
          <span className="text-sm text-text-secondary md:hidden">
            Page {page} of {last}
          </span>
          {pageNumbers(page, last).map((n, index) =>
            n === 0 ? (
              <span key={`gap-${index}`} className="w-6 text-center text-text-secondary max-md:hidden">
                …
              </span>
            ) : (
              <Button
                key={n}
                // filled and heavier, like the chosen period of a Segmented
                variant={n === page ? "crm-action" : "ghost"}
                size="icon"
                aria-label={`Page ${n}`}
                aria-current={n === page ? "page" : undefined}
                onClick={() => onPage(n)}
                className={cn("tabular-nums max-md:hidden", n !== page && "font-normal")}
              >
                {n}
              </Button>
            ),
          )}
          <Button onClick={() => onPage(page + 1)} aria-disabled={page >= last} className="px-4">
            Next
            <ChevronRight aria-hidden className="size-4" />
          </Button>
        </nav>
      )}
    </div>
  );
}
