"use client";

import { use } from "react";
import {
  Area,
  AreaChart as Recharts,
  CartesianGrid,
  Tooltip,
  usePlotArea,
  useYAxisScale,
  XAxis,
  YAxis,
  type DotItemDotProps,
} from "recharts";
import { AXIS, axisTicks, CHART_STYLE, ChartLegend, ChartTable, ChartTip, TableView, useGrowOnce } from "./chart-parts";

type Row = {
  /** "26 Dec" */
  label: string;
  /** In the order of `names` */
  values: [number, number];
};

type Props = {
  /** Always Customers first: a thing keeps its grey in every chart. */
  names: [string, string];
  /** What one point is, as the first column of the table: "Day", "Month" */
  step: string;
  data: Row[];
};

const COLORS = ["var(--color-chart-1)", "var(--color-chart-4)"];
const MARKS = ["h-0.5 w-4 bg-chart-1", "h-0.5 w-4 bg-chart-4"];
const number = new Intl.NumberFormat("en-IN");

/** The names behind the last points, moved apart when the lines end close together. */
function EndNames({ names, values }: { names: string[]; values: number[] }) {
  const area = usePlotArea();
  const scale = useYAxisScale();
  if (!area || !scale) return null;
  let [first, second] = values.map((value) => scale(value) ?? area.y);
  const missing = 14 - Math.abs(first - second);
  if (missing > 0) {
    const shift = (first <= second ? missing : -missing) / 2;
    first -= shift;
    second += shift;
  }
  // clear of the dates below the chart
  const lowest = area.y + area.height - 4;
  const below = Math.max(0, first - lowest, second - lowest);
  return [first, second].map((y, index) => (
    <text
      key={names[index]}
      x={area.x + area.width + 10}
      y={y - below}
      dominantBaseline="central"
      fontSize={12}
      fill="var(--color-text-secondary)"
    >
      {names[index]}
    </text>
  ));
}

/** Two counts over time. Goes inside a ChartCard. Started from the Watermelon UI charts (MIT, see THIRD-PARTY.md). */
export function LineChart({ names, step, data }: Props) {
  const growth = useGrowOnce();
  const ticks = axisTicks(Math.max(...data.flatMap((row) => row.values)));

  if (use(TableView)) {
    return (
      <ChartTable
        head={[step, ...names]}
        rows={data.map((row) => [row.label, ...row.values.map((value) => number.format(value))])}
      />
    );
  }
  return (
    <>
      <ChartLegend items={names.map((name, index) => ({ name, mark: MARKS[index] }))} />
      <Recharts
        responsive
        style={CHART_STYLE}
        margin={{ top: 12, right: Math.max(...names.map((name) => name.length)) * 7 + 14, bottom: 0, left: 0 }}
        data={data}
        aria-label={`${names.join(" and ")}. The left and right arrow keys read the values.`}
      >
        <CartesianGrid vertical={false} stroke="var(--color-border)" />
        {/* the padding keeps the first date off the left edge */}
        <XAxis dataKey="label" {...AXIS} padding={{ left: 12 }} interval="equidistantPreserveEnd" minTickGap={12} />
        <YAxis
          {...AXIS}
          width="auto"
          ticks={ticks}
          domain={[0, ticks[ticks.length - 1]]}
          tickFormatter={(value: number) => number.format(value)}
        />
        <Tooltip
          animationDuration={200}
          cursor={{ stroke: "var(--color-border-input)" }}
          content={({ active, payload }) => {
            const row: Row | undefined = payload[0]?.payload;
            return (
              <ChartTip
                active={active && row !== undefined}
                rows={row ? names.map((name, index) => ({ name, value: number.format(row.values[index]) })) : []}
                heading={row?.label}
              />
            );
          }}
        />
        {names.map((name, index) => (
          <Area
            key={name}
            name={name}
            // straight: a curve through 0, 1 and 2 shows half orders
            type="linear"
            dataKey={(row: Row) => row.values[index]}
            stroke={COLORS[index]}
            strokeWidth={2}
            // a wash under the first line only, so light that the second line keeps its 3:1 contrast on it
            fill={index === 0 ? COLORS[0] : "none"}
            fillOpacity={0.05}
            activeDot={{ r: 4, strokeWidth: 0, fill: COLORS[index] }}
            dot={({ cx, cy, index: point }: DotItemDotProps) =>
              point === data.length - 1 && <circle key={name} cx={cx} cy={cy} r={4} fill={COLORS[index]} />
            }
            {...growth}
          />
        ))}
        {data.length > 0 && <EndNames names={names} values={data[data.length - 1].values} />}
      </Recharts>
    </>
  );
}
