"use client";

import Link from "next/link";
import { use } from "react";
import { Pie, PieChart, Tooltip } from "recharts";
import { cn } from "@/lib/cn";
import { ChartTable, ChartTip, TableView, useGrowOnce } from "./chart-parts";

type Row = {
  /** "To confirm" */
  label: string;
  value: number;
  /** The list of these orders */
  href?: string;
};

type Props = {
  /** Under the total in the middle: "open orders" */
  name: string;
  /** What one part is, as the first column of the table: "Step" */
  step: string;
  /** At most four, the earliest step first */
  data: Row[];
};

const COLORS = [1, 2, 3, 4].map((step) => `var(--color-chart-${step})`);
const MARKS = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4"];
const number = new Intl.NumberFormat("en-IN");

/** Parts of one total. Goes inside a compact ChartCard. Started from the Watermelon UI charts (MIT, see THIRD-PARTY.md). */
export function RingChart({ name, step, data }: Props) {
  const growth = useGrowOnce();

  if (use(TableView)) {
    return <ChartTable head={[step, name]} rows={data.map((row) => [row.label, number.format(row.value)])} />;
  }
  const total = data.reduce((sum, row) => sum + row.value, 0);
  const parts = data.filter((row) => row.value > 0).length;
  return (
    <div className="@container">
      <div className="flex flex-col items-center gap-4 @[18rem]:flex-row">
        {/* the list says the same in words, so screen readers skip the ring */}
        <div aria-hidden className="relative size-40 shrink-0">
          {/* before the chart, so its tooltip covers it */}
          <p className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl/9 font-semibold tracking-[-0.02em]">{number.format(total)}</span>
            <span className="text-xs text-text-secondary">{name}</span>
          </p>
          <PieChart
            width={160}
            height={160}
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            accessibilityLayer={false}
          >
            <Tooltip
              animationDuration={200}
              content={({ active, payload }) => {
                const row: Row | undefined = payload[0]?.payload;
                return (
                  <ChartTip
                    active={active && row !== undefined}
                    rows={row ? [{ value: number.format(row.value), name: row.label }] : []}
                  />
                );
              }}
            />
            <Pie
              data={data.map((row, index) => ({ ...row, fill: COLORS[index] }))}
              dataKey="value"
              rootTabIndex={-1}
              nameKey="label"
              // 22 px of colour between two edges of 1 px; the edges are also the 2 px gaps
              innerRadius={56}
              outerRadius={80}
              stroke={parts > 1 ? "var(--color-bg)" : "none"}
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
              minAngle={5}
              {...growth}
            />
          </PieChart>
        </div>
        <ul className="-mr-2 w-full min-w-0 flex-1 text-sm">
          {data.map((row, index) => {
            const content = (
              <>
                <span aria-hidden className={cn("size-3 shrink-0", MARKS[index])} />
                <span className="flex-1">{row.label}</span>
                <span className="font-semibold tabular-nums">{number.format(row.value)}</span>
              </>
            );
            const look = "flex min-h-11 items-center gap-2 rounded-field px-2";
            return (
              <li key={row.label}>
                {row.href ? (
                  <Link href={row.href} className={cn(look, "transition hover:bg-bg-muted")}>
                    {content}
                  </Link>
                ) : (
                  <span className={look}>{content}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
