// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BarChart } from "@/components/charts/bar-chart";
import { ChartCard } from "@/components/charts/chart-card";
import { axisTicks } from "@/components/charts/chart-parts";
import { LineChart } from "@/components/charts/line-chart";
import { RingChart } from "@/components/charts/ring-chart";

// jsdom does no layout, and a chart without a size draws nothing
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(600);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(240);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function setup(chart: ReactNode) {
  render(<ChartCard title="Last days">{chart}</ChartCard>);
  const user = userEvent.setup();
  return {
    /** What the tooltip says at each point, read with the arrow keys. */
    async readChart(points: number) {
      screen.getByRole("application").focus();
      const seen: string[] = [];
      for (let point = 0; point < points; point++) {
        if (point > 0) await user.keyboard("{ArrowRight}");
        seen.push(
          within(await screen.findByRole("status"))
            .getAllByRole("paragraph")
            .map(text)
            .join(" | "),
        );
      }
      return seen;
    },
    async readTable() {
      await user.click(screen.getByRole("button", { name: "Show as table" }));
      return screen.getAllByRole("row").map((row) => [...row.children].map(text).join(" | "));
    },
  };
}

const text = (element: Element) => element.textContent;

test("bars: the table has the numbers of the chart", async () => {
  const { readChart, readTable } = setup(
    <BarChart
      name="Sales"
      step="Day"
      data={[
        { label: "24 Dec", value: 1_02_500_50 },
        { label: "25 Dec", value: 0 },
        { label: "26 Dec", value: 38_240_00, unfinished: true },
      ]}
    />,
  );
  expect(await readChart(3)).toEqual([
    "₹1,02,500.50 Sales | 24 Dec",
    "₹0.00 Sales | 25 Dec",
    "₹38,240.00 Sales | 26 Dec, not finished yet",
  ]);
  expect(await readTable()).toEqual([
    "Day | Sales",
    "24 Dec | ₹1,02,500.50",
    "25 Dec | ₹0.00",
    "26 Dec (not finished yet) | ₹38,240.00",
  ]);
});

test("lines: the table has the numbers of the chart", async () => {
  const { readChart, readTable } = setup(
    <LineChart
      names={["Customers", "Retailers"]}
      step="Month"
      data={[
        { label: "Nov", values: [1240, 85] },
        { label: "Dec", values: [980, 0] },
      ]}
    />,
  );
  expect(await readChart(2)).toEqual(["1,240 Customers | 85 Retailers | Nov", "980 Customers | 0 Retailers | Dec"]);
  expect(await readTable()).toEqual(["Month | Customers | Retailers", "Nov | 1,240 | 85", "Dec | 980 | 0"]);
});

test("ring: total, list and table agree", async () => {
  const { readTable } = setup(
    <RingChart
      name="open orders"
      step="Step"
      data={[
        { label: "To confirm", value: 1200, href: "/crm/orders/?status=placed" },
        { label: "To pack", value: 34 },
        { label: "To dispatch", value: 0 },
      ]}
    />,
  );
  expect(screen.getByText("open orders").previousElementSibling?.textContent).toBe("1,234");
  expect(screen.getAllByRole("listitem").map(text)).toEqual(["To confirm1,200", "To pack34", "To dispatch0"]);
  expect(screen.getByRole("link", { name: /^To confirm/ }).getAttribute("href")).toContain("status=placed");
  expect(await readTable()).toEqual(["Step | open orders", "To confirm | 1,200", "To pack | 34", "To dispatch | 0"]);
});

test("axis: 4 or 5 lines of whole numbers from zero to at least the highest value", () => {
  expect(axisTicks(0)).toEqual([0, 1, 2, 3]);
  expect(axisTicks(100)).toEqual([0, 25, 50, 75, 100]);
  expect(axisTicks(101)).toEqual([0, 50, 100, 150]);
  for (const max of [1, 2, 3, 4, 5, 7, 9, 10, 11, 24, 99, 1240, 1_02_500_50, 98_76_54_321_00]) {
    const ticks = axisTicks(max);
    expect(ticks[0]).toBe(0);
    expect(ticks.at(-1), `highest line for ${max}`).toBeGreaterThanOrEqual(max);
    expect([4, 5], `lines for ${max}`).toContain(ticks.length);
    expect(ticks.every(Number.isInteger)).toBe(true);
  }
});
