"use client";

import { use } from "react";
import {
  Bar,
  BarChart as Recharts,
  CartesianGrid,
  pattern,
  Tooltip,
  useActiveTooltipCoordinate,
  useActiveTooltipDataPoints,
  useChartWidth,
  useYAxisScale,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney, formatMoneyShort } from "@/lib/format";
import { AXIS, axisTicks, CHART_STYLE, ChartLegend, ChartTable, ChartTip, TableView, useGrowOnce } from "./chart-parts";

type Row = {
  /** "26 Dec" */
  label: string;
  /** Paise */
  value: number;
  /** The day or month that isn't over yet. */
  unfinished?: boolean;
};

type Props = {
  /** What the bars are: "Sales" */
  name: string;
  /** What one bar is, as the first column of the table: "Day", "Month" */
  step: string;
  data: Row[];
};

const HATCHED = {
  stroke: "var(--color-chart-1)",
  strokeWidth: 1.5,
  fill: {
    color: "var(--color-chart-1)",
    definition: pattern({
      width: 6,
      height: 6,
      rotation: -45,
      path: "M0 3H6",
      strokeWidth: 3,
      color: "var(--color-bg)",
      opacity: 1,
    }),
  },
};

/** The tooltip, centred above the bar instead of beside the pointer. */
function BarTip({ name }: { name: string }) {
  const row = useActiveTooltipDataPoints<Row>()?.[0];
  const x = useActiveTooltipCoordinate()?.x;
  const y = useYAxisScale()?.(row?.value);
  const width = useChartWidth();
  const placed = x !== undefined && y !== undefined && width !== undefined;

  return (
    <Tooltip
      animationDuration={200}
      cursor={false}
      position={placed ? { x, y } : undefined}
      // the percentages are the tooltip's own size; the clamp keeps it inside the chart at the first and last bar
      wrapperStyle={placed ? { translate: `clamp(${-x}px, -50%, ${width - x}px - 100%) calc(-100% - 8px)` } : undefined}
      content={({ active }) => (
        <ChartTip
          active={active && row !== undefined}
          rows={row ? [{ value: formatMoney(row.value), name }] : []}
          heading={row && (row.unfinished ? `${row.label}, not finished yet` : row.label)}
        />
      )}
    />
  );
}

/** ₹ per day or month. Goes inside a ChartCard. Started from the Watermelon UI charts (MIT, see THIRD-PARTY.md). */
export function BarChart({ name, step, data }: Props) {
  const growth = useGrowOnce();
  const ticks = axisTicks(Math.max(...data.map((row) => row.value)));

  if (use(TableView)) {
    return (
      <ChartTable
        head={[step, name]}
        rows={data.map((row) => [
          row.unfinished ? `${row.label} (not finished yet)` : row.label,
          formatMoney(row.value),
        ])}
      />
    );
  }
  return (
    <>
      <ChartLegend
        items={[
          { name, mark: "size-3 bg-chart-1" },
          ...(data.some((row) => row.unfinished)
            ? [
                {
                  name: "Not finished yet",
                  mark: "size-3 border border-chart-1 bg-[repeating-linear-gradient(135deg,var(--color-chart-1)_0_2px,transparent_2px_4px)]",
                },
              ]
            : []),
        ]}
      />
      <Recharts
        responsive
        style={CHART_STYLE}
        margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        data={data.map((row) => (row.unfinished ? { ...row, ...HATCHED } : row))}
        barCategoryGap="15%"
        aria-label={`${name}. The left and right arrow keys read the values.`}
      >
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        <XAxis dataKey="label" {...AXIS} interval="equidistantPreserveEnd" minTickGap={12} />
        <YAxis
          {...AXIS}
          width="auto"
          ticks={ticks}
          domain={[0, ticks[ticks.length - 1]]}
          tickFormatter={formatMoneyShort}
        />
        <BarTip name={name} />
        <Bar dataKey="value" fill="var(--color-chart-1)" maxBarSize={24} radius={[6, 6, 0, 0]} {...growth} />
      </Recharts>
    </>
  );
}
