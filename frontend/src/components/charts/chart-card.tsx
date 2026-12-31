"use client";

import { catchError } from "next/error";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { LoadError } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { TableView } from "./chart-parts";

/** The drawing part of a chart is a file of its own. If it doesn't arrive, only its card says so. */
const ChartBoundary = catchError(() => (
  // a file that failed is not asked for again until the page is loaded again
  <LoadError title="Couldn't load this chart." onRetry={() => location.reload()} />
));

type Props = {
  title: string;
  /** The big number: "₹4,82,300". Pass "" while loading, so its room is kept. */
  figure?: string;
  /** One line about the number: "₹52,000 more than the week before". Pass "" while loading. */
  note?: string;
  /** The main message in one sentence, for screen readers. */
  summary?: string;
  /** No numbers yet: grey shapes in the final size. */
  loading?: boolean;
  /** Another period was chosen: the old chart stays, faded, until the new numbers arrive. */
  refetching?: boolean;
  /** "No sales in this period." Shown where the chart would be. */
  empty?: string;
  error?: ComponentProps<typeof LoadError>;
  /** For the ring, which is lower than the other charts. */
  compact?: boolean;
  children: ReactNode;
};

/** The card around one BarChart, LineChart or RingChart. */
export function ChartCard(props: Props) {
  const { title, figure, note, summary, loading, refetching, empty, error, compact, children } = props;
  const [table, setTable] = useState(false);
  const height = compact ? "min-h-44" : "min-h-68";
  return (
    <Card aria-busy={loading || refetching || undefined} className={cn(compact && "flex flex-col")}>
      <div className="flex items-center justify-between gap-3">
        <CardTitle>{title}</CardTitle>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setTable(!table)}
          className={cn("-mr-4", (loading || error || empty) && "invisible")}
        >
          {table ? "Show as chart" : "Show as table"}
        </Button>
      </div>
      {/* the ring stays in the middle when the card beside it is higher */}
      <div className={cn("transition-opacity duration-200", refetching && "opacity-40", compact && "my-auto")}>
        {figure !== undefined && !error && (
          <p className="mt-1 text-3xl/9 font-semibold tracking-[-0.02em] md:text-4xl/10">
            {loading ? <Skeleton className="h-9 w-40 md:h-10" /> : figure}
          </p>
        )}
        {note !== undefined && !error && (
          <p className="mt-1 text-sm text-text-secondary">{loading ? <Skeleton className="h-5 w-56" /> : note}</p>
        )}
        <div className={cn("mt-4 grid", height)}>
          {loading ? (
            <Skeleton className="h-full" />
          ) : error ? (
            <div className="grid place-items-center">
              <LoadError {...error} />
            </div>
          ) : empty ? (
            <p className="grid place-items-center text-text-secondary">{empty}</p>
          ) : (
            <div className="min-w-0">
              {summary && <p className="sr-only">{summary}</p>}
              <ChartBoundary>
                <TableView value={table}>{children}</TableView>
              </ChartBoundary>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
