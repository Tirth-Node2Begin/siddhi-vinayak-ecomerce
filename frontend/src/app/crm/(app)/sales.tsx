"use client";

import dynamic from "next/dynamic";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import type { ComponentProps } from "react";
import { ChartCard } from "@/components/charts/chart-card";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/hooks/use-dashboard";
import type { Dashboard, Period } from "@/lib/crm-api";
import { formatRupees } from "@/lib/format";

const BarChart = dynamic(() => import("@/components/charts/bar-chart").then((file) => file.BarChart), {
  ssr: false,
  loading: () => <Skeleton className="h-68" />,
});
const LineChart = dynamic(() => import("@/components/charts/line-chart").then((file) => file.LineChart), {
  ssr: false,
  loading: () => <Skeleton className="h-68" />,
});

const PERIODS = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
  { value: "year", label: "Year" },
] as const;

const day = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });
const month = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "short" });
const range = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", dateStyle: "medium" });

// By the number of points. Not by the chosen period, because the old numbers stay until the new ones arrive.
const WORDS: Record<number, { step: string; label: Intl.DateTimeFormat; before: string } | undefined> = {
  7: { step: "Day", label: day, before: "the week before" },
  30: { step: "Day", label: day, before: "the 30 days before" },
  12: { step: "Month", label: month, before: "the 12 months before" },
};

export function compare(total: number, previous: number, before: string) {
  const change = total - previous;
  if (previous === 0) return `Nothing sold in ${before}`;
  if (change === 0) return `The same as ${before}`;
  return `${formatRupees(Math.abs(change))} ${change > 0 ? "more" : "less"} than ${before}`;
}

type ChartsProps = {
  period?: Period;
  onPeriod?: (period: Period) => void;
  sales?: Dashboard["sales"];
  refetching?: boolean;
  error?: ComponentProps<typeof ChartCard>["error"];
};

/** Two cells of the dashboard's grid. Without numbers they are grey shapes of the same size. */
export function SalesCharts({ period = "week", onPeriod = () => {}, sales, refetching, error }: ChartsProps) {
  const { step, label, before } = WORDS[sales?.points.length ?? 7]!;
  const state = { loading: !sales && !error, refetching, error };
  const customers = sales?.points.reduce((sum, point) => sum + point.customerOrders, 0) ?? 0;
  const retailers = sales?.points.reduce((sum, point) => sum + point.retailerOrders, 0) ?? 0;
  const title = `Sales were ${formatRupees(sales?.totalPaise ?? 0)}`;
  const note = compare(sales?.totalPaise ?? 0, sales?.previousTotalPaise ?? 0, before);
  return (
    <>
      <section aria-label="Sales" className="flex min-w-0 flex-col gap-4 max-lg:mt-4 lg:col-span-2 lg:row-start-1">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="text-xs font-semibold tracking-[0.06em] text-text-secondary uppercase">Sales and orders</h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-sm text-text-secondary">
              {sales && range.formatRange(new Date(sales.from), new Date(sales.to))}
            </p>
            <Segmented label="Period" value={period} onValueChange={onPeriod} options={PERIODS} />
          </div>
        </div>
        <ChartCard
          {...state}
          title="Sales"
          figure={sales ? formatRupees(sales.totalPaise) : ""}
          note={sales ? note : ""}
          summary={`${title}. ${note}.`}
          empty={sales?.totalPaise === 0 ? "No sales in this period." : undefined}
        >
          <BarChart
            name="Sales"
            step={step}
            data={(sales?.points ?? []).map((point) => ({
              label: label.format(new Date(point.from)),
              value: point.amountPaise,
              unfinished: point.unfinished,
            }))}
          />
        </ChartCard>
      </section>
      <section aria-label="Orders" className="grid min-w-0 lg:col-span-2 lg:row-start-2">
        <ChartCard
          {...state}
          title="Orders"
          summary={`${customers + retailers} orders: ${customers} from customers and ${retailers} from retailers.`}
          empty={sales && customers + retailers === 0 ? "No orders in this period." : undefined}
        >
          <LineChart
            names={["Customers", "Retailers"]}
            step={step}
            data={(sales?.points ?? []).map((point) => ({
              label: label.format(new Date(point.from)),
              values: [point.customerOrders, point.retailerOrders],
            }))}
          />
        </ChartCard>
      </section>
    </>
  );
}

/** Sales and orders of a week, month or year. The period is in the address, so Back brings it back too. */
export function Sales() {
  const [period, setPeriod] = useQueryState(
    "period",
    parseAsStringLiteral(PERIODS.map(({ value }) => value)).withDefault("week"),
  );
  const { data, isPlaceholderData, isError, isFetching, refetch } = useDashboard(period);
  return (
    <SalesCharts
      period={period}
      onPeriod={setPeriod}
      sales={data?.sales}
      refetching={isPlaceholderData}
      error={isError ? { title: "Couldn't load the sales.", onRetry: refetch, retrying: isFetching } : undefined}
    />
  );
}
