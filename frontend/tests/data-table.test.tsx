// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { DataTable, type Column } from "@/components/crm/data-table";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
afterEach(cleanup);

type Row = { id: string; number: string; city: string; total: number };
const COLUMNS: Column<Row>[] = [
  { key: "number", head: "Order", cell: (row) => row.number, card: "1 left" },
  { key: "city", head: "City", cell: (row) => <a href="#city">{row.city}</a> },
  { key: "total", head: "Total", cell: (row) => row.total, sortable: true, right: true, card: "2 right" },
];
const ROWS: Row[] = [{ id: "1", number: "SV-1", city: "Surat", total: 500 }];
const show = (props: Partial<ComponentProps<typeof DataTable<Row>>>) =>
  render(<DataTable label="Orders" columns={COLUMNS} rows={ROWS} empty={<p>No orders</p>} {...props} />);

test("sorting: the largest first, then the other way round", async () => {
  const onSort = vi.fn();
  const { rerender } = show({ sort: "number:desc", onSort });
  const head = () => screen.getByRole("columnheader", { name: "Total" });
  expect(head().getAttribute("aria-sort")).toBeNull();
  await userEvent.click(within(head()).getByRole("button"));
  expect(onSort).toHaveBeenLastCalledWith("total:desc");

  rerender(<DataTable label="Orders" columns={COLUMNS} rows={ROWS} empty="" sort="total:desc" onSort={onSort} />);
  expect(head().getAttribute("aria-sort")).toBe("descending");
  await userEvent.click(within(head()).getByRole("button"));
  expect(onSort).toHaveBeenLastCalledWith("total:asc");
  expect(within(screen.getByRole("columnheader", { name: "Order" })).queryByRole("button")).toBeNull();
});

test("cards on phones: a column without a place isn't shown there", () => {
  show({});
  const [number, city, total] = screen.getAllByRole("cell").map((cell) => cell.className);
  expect(number).toContain("max-md:row-start-1");
  expect(city).toContain("max-md:hidden");
  expect(total).toContain("max-md:row-start-2");
  expect(total).toContain("max-md:text-right");
});

test("a click on the row opens it once, a link inside keeps its own click", async () => {
  show({ href: (row) => `#order-${row.id}` });
  const opened = vi.fn((event: Event) => event.preventDefault());
  const link = screen.getByRole("link", { name: "SV-1" });
  link.addEventListener("click", opened);
  await userEvent.click(screen.getByRole("cell", { name: "500" }));
  expect(opened).toHaveBeenCalledTimes(1);
  await userEvent.click(link);
  expect(opened).toHaveBeenCalledTimes(2);
  await userEvent.click(screen.getByRole("link", { name: "Surat" }));
  expect(opened).toHaveBeenCalledTimes(2);
});

test("loading, empty and failed", () => {
  const { container, rerender } = show({ rows: undefined });
  expect(container.querySelector("[aria-busy=true]")).not.toBeNull();
  const table = (props: object) => <DataTable label="Orders" columns={COLUMNS} empty={<p>No orders</p>} {...props} />;
  rerender(table({ rows: [] }));
  expect(screen.getByText("No orders")).toBeTruthy();
  rerender(table({ error: { title: "Couldn't load the orders", onRetry: () => {} } }));
  expect(screen.getByText("Couldn't load the orders")).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
});
