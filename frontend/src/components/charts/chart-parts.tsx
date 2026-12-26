"use client";

import { createContext, useState, type CSSProperties } from "react";
import { cn } from "@/lib/cn";

// What the three charts share. Pages use ChartCard, BarChart, LineChart and RingChart.

/** True while the reader has chosen "Show as table" in the card. */
export const TableView = createContext(false);

export const CHART_STYLE: CSSProperties = { width: "100%", height: 240 };

export const AXIS = {
  axisLine: false,
  tickLine: false,
  tick: { fill: "var(--color-text-secondary)", fontSize: 12 },
};

/** 4 or 5 lines from zero, in steps people count in: 1, 2, 2.5 or 5 with any number of zeros. */
export function axisTicks(max: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(max, 4) / 4));
  const steps = [1, 2, 2.5, 5, 10].map((step) => step * power).filter(Number.isInteger); // no half orders
  const step = steps.find((step) => step * 4 >= max) ?? max;
  return Array.from({ length: Math.max(3, Math.ceil(max / step)) + 1 }, (_, line) => line * step);
}

/** The marks grow once, when the chart appears. Not again for another period or after "Show as table". */
export function useGrowOnce() {
  const [grown, setGrown] = useState(false);
  return {
    isAnimationActive: grown ? false : ("auto" as const), // "auto" follows reduced motion
    animationBegin: 0,
    animationDuration: 400,
    animationEasing: "cubic-bezier(0.2,0,0,1)" as const,
    onAnimationEnd: () => setGrown(true),
  };
}

/** `mark` is the look of the sign before the name. */
export function ChartLegend({ items }: { items: { name: string; mark: string }[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 text-sm text-text-secondary">
      {items.map(({ name, mark }) => (
        <li key={name} className="flex items-center gap-2">
          <span aria-hidden className={cn("shrink-0", mark)} />
          {name}
        </li>
      ))}
    </ul>
  );
}

type TipProps = { active: boolean; heading?: string; rows: { value: string; name: string }[] };

/** The charcoal tooltip. It is a live region, so the arrow keys read the values out. */
export function ChartTip({ active, heading, rows }: TipProps) {
  return (
    <div role="status">
      {active && (
        <div className="inverse rounded-field bg-bg px-3 py-2 text-sm whitespace-nowrap text-text shadow-float">
          {rows.map(({ value, name }) => (
            <p key={name}>
              <strong className="font-semibold tabular-nums">{value}</strong> {name}
            </p>
          ))}
          {heading && <p className="text-xs text-text-secondary">{heading}</p>}
        </div>
      )}
    </div>
  );
}

/** The same numbers as the chart. `head` starts with the name of the first column. */
export function ChartTable({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    // a long table scrolls in the room of the chart, and the keyboard can get into it
    <div role="region" aria-label={head.slice(1).join(", ")} tabIndex={0} className="max-h-68 overflow-y-auto">
      <table className="w-full text-sm tabular-nums">
        <thead className="sticky top-0 bg-bg-muted text-xs tracking-[0.06em] text-text-secondary uppercase">
          <tr>
            {head.map((name) => (
              <th key={name} scope="col" className="h-8 px-3 text-right font-semibold first:text-left">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map(([label, ...values]) => (
            <tr key={label}>
              <th scope="row" className="h-8 px-3 text-left font-normal">
                {label}
              </th>
              {values.map((value, column) => (
                <td key={head[column + 1]} className="px-3 text-right">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
