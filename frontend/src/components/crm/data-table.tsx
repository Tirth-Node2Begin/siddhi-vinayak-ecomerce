import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { LoadError } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";

const CARD_PLACES = {
  "1 left": "max-md:row-start-1",
  "1 right": "max-md:row-start-1 max-md:text-right",
  "2 left": "max-md:row-start-2",
  "2 right": "max-md:row-start-2 max-md:text-right",
  "3 left": "max-md:row-start-3",
  "3 right": "max-md:row-start-3 max-md:text-right",
};

export type Column<T> = {
  /** Also its name in `sort`. */
  key: string;
  head: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  /** Numbers and money stand on the right. */
  right?: boolean;
  /** Line and side in the card that a row is on phones. Without it the column isn't shown there. */
  card?: keyof typeof CARD_PLACES;
  /** Width, and from which width of the table it is shown: "w-32 md:@max-[52rem]:hidden". Long text needs "whitespace-normal". */
  className?: string;
};

type Props<T> = {
  /** What screen readers call the table: "Orders" */
  label: string;
  columns: Column<T>[];
  /** Undefined while loading */
  rows?: T[];
  /** Where a row leads. The first column is the link; a click anywhere on the row opens it too. */
  href?: (row: T) => string;
  /** For a row that belongs to the one above it: "max-md:ml-6" */
  rowClassName?: (row: T) => string | undefined;
  /** "createdAt:desc" */
  sort?: string;
  onSort?: (sort: string) => void;
  /** Other rows are on their way: the old ones stay, faded. */
  refetching?: boolean;
  error?: ComponentProps<typeof LoadError>;
  /** An empty state, in place of the rows */
  empty: ReactNode;
  /** Above and below the rows, inside the card */
  heading?: ReactNode;
  footer?: ReactNode;
};

const BOX = "max-md:on-card max-md:rounded-card max-md:bg-bg";
const CELL = "px-3 whitespace-nowrap first:pl-5 last:pr-5 max-md:p-0 max-md:first:pl-0 max-md:last:pr-0";

function openRow(event: ReactMouseEvent<HTMLElement>) {
  const pressedSomething = (event.target as Element).closest("a, button");
  if (pressedSomething || getSelection()?.toString()) return;
  // with the same keys held down, so Ctrl opens a new tab
  event.currentTarget.querySelector("a")?.dispatchEvent(new MouseEvent("click", event.nativeEvent));
}

function SortButton({ head, sorted, onClick }: { head: string; sorted?: string; onClick: () => void }) {
  const Icon = sorted ? (sorted === "desc" ? ArrowDown : ArrowUp) : ChevronsUpDown;
  return (
    <button
      type="button"
      onClick={onClick}
      className="-mx-2 inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-field px-2 tracking-[inherit] uppercase transition hover:bg-bg-selected pointer-coarse:min-h-11"
    >
      {head}
      <Icon aria-hidden className={cn("size-3.5", !sorted && "text-text-muted")} />
    </button>
  );
}

/** A list in a card. On phones every row is a card of its own. */
export function DataTable<T extends { id: string }>(props: Props<T>) {
  const { label, columns, rows, href, rowClassName, sort, onSort, refetching, error, empty, heading, footer } = props;
  const [sortKey, direction] = sort?.split(":") ?? [];
  const place = (column: Column<T>) =>
    cn(
      CELL,
      column.right && "text-right tabular-nums",
      column.card ? CARD_PLACES[column.card] : "max-md:hidden",
      column.className,
    );

  return (
    <div
      aria-busy={!error && (!rows || refetching)}
      className="@container md:on-card md:overflow-hidden md:rounded-card md:bg-bg"
    >
      {heading && <div className="flex items-center justify-between gap-3 pb-3 md:px-5 md:py-4">{heading}</div>}
      {error ? (
        <div className={BOX}>
          <LoadError {...error} />
        </div>
      ) : rows?.length === 0 ? (
        <div className={BOX}>{empty}</div>
      ) : (
        <table
          aria-label={label}
          className={cn("w-full text-sm transition-opacity duration-200 max-md:block", refetching && "opacity-40")}
        >
          {/* on phones only what can be sorted is left of it */}
          <thead className="text-left text-xs text-text-secondary max-md:block md:bg-bg-muted">
            <tr
              className={cn(
                "max-md:hidden",
                onSort &&
                  "max-md:flex max-md:items-center max-md:gap-6 max-md:before:whitespace-nowrap max-md:before:content-['Sort_by']",
              )}
            >
              {columns.map((column) => {
                const sorted = column.key === sortKey ? direction : undefined;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={sorted ? (sorted === "desc" ? "descending" : "ascending") : undefined}
                    className={cn(
                      place(column),
                      "h-11 font-semibold tracking-[0.06em] uppercase",
                      column.sortable ? "max-md:block" : "max-md:hidden",
                    )}
                  >
                    {column.sortable && onSort ? (
                      <SortButton
                        head={column.head}
                        sorted={sorted}
                        onClick={() => onSort(`${column.key}:${sorted === "desc" ? "asc" : "desc"}`)}
                      />
                    ) : (
                      column.head
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="max-md:flex max-md:flex-col max-md:gap-2 md:divide-y md:divide-border">
            {(rows ?? Array.from({ length: 8 }, () => undefined)).map((row, index) => (
              <tr
                key={row?.id ?? index}
                onClick={row && href && openRow}
                className={cn(
                  BOX,
                  "transition max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:gap-x-4 max-md:gap-y-1 max-md:p-4",
                  href && "cursor-pointer hover:bg-bg-muted",
                  row && rowClassName?.(row),
                )}
              >
                {columns.map((column, position) => (
                  <td key={column.key} className={cn(place(column), "md:h-14 md:py-2")}>
                    {!row ? (
                      <Skeleton className={cn("my-0.5 inline-block h-4", column.right ? "w-16" : "w-20")} />
                    ) : href && position === 0 ? (
                      <Link href={href(row)} className="block rounded-field font-semibold">
                        {column.cell(row)}
                      </Link>
                    ) : (
                      column.cell(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {footer}
    </div>
  );
}
