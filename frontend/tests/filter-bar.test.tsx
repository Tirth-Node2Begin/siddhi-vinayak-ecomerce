// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";

vi.mock("@/components/crm/crm-search", () => ({ CrmSearch: () => null }));

const FILTERS: Filter[] = [
  {
    kind: "several",
    key: "status",
    label: "Status",
    all: "All statuses",
    options: [
      { value: "PLACED", label: "Placed" },
      { value: "PACKED", label: "Packed" },
    ],
  },
  {
    kind: "one",
    key: "category",
    label: "Category",
    all: "All categories",
    options: [{ value: "c1", label: "Lighting" }],
  },
  { kind: "date", key: "from", label: "From" },
];
const NOTHING = { q: "", status: [] as string[], category: null as string | null, from: null as string | null };
const EVERYTHING = { q: "", status: ["PLACED", "PACKED"], category: "c1", from: "2026-12-24" };

function List({ start }: { start: typeof NOTHING }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <FilterBar
        filters={FILTERS}
        value={value}
        onChange={(change) => setValue({ ...value, ...change })}
        onClear={() => setValue(NOTHING)}
        onClearSearch={() => {}}
        total={3}
        settled
        noun={["product", "products"]}
      />
      <output>{JSON.stringify(value)}</output>
    </>
  );
}

const value = () => JSON.parse(document.querySelector("output")!.textContent!);
const filtersButton = () => screen.getByRole("button", { name: /^Filters/ });
const chipNames = () =>
  screen.queryAllByRole("button", { name: /^Remove filter/ }).map((chip) => chip.getAttribute("aria-label"));

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}; // jsdom has none of these
  Element.prototype.hasPointerCapture = () => false;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("choosing in a select keeps the dropdown open, Escape closes one after the other", async () => {
  const user = userEvent.setup();
  render(<List start={NOTHING} />);
  await user.click(filtersButton());
  screen.getByRole("combobox", { name: "Category" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Lighting" }));
  expect(value().category).toBe("c1");
  expect(screen.getByRole("dialog", { name: "Filters" })).toBeTruthy();

  screen.getByRole("combobox", { name: "Category" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getByRole("listbox")).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByRole("dialog", { name: "Filters" })).toBeTruthy();
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(filtersButton()));
});

test("the footer clears without closing, and Show closes", async () => {
  const user = userEvent.setup();
  render(<List start={EVERYTHING} />);
  await user.click(filtersButton());
  const dropdown = within(screen.getByRole("dialog"));
  await user.click(dropdown.getByRole("button", { name: "Clear filters" }));
  expect(value()).toEqual(NOTHING);
  await user.click(dropdown.getByRole("button", { name: "Show 3 products" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  await vi.waitFor(() => expect(document.activeElement).toBe(filtersButton()));
});

test("every chosen value is a chip, and removing one hands the focus on", async () => {
  const user = userEvent.setup();
  render(<List start={EVERYTHING} />);
  expect(chipNames()).toEqual([
    "Remove filter Status: Placed",
    "Remove filter Status: Packed",
    "Remove filter Category: Lighting",
    "Remove filter From: 24 Dec 2026",
  ]);
  const press = (name: string) => user.click(screen.getByRole("button", { name }));
  const focused = () => document.activeElement?.getAttribute("aria-label");

  await press("Remove filter Status: Placed");
  expect(value()).toEqual({ ...EVERYTHING, status: ["PACKED"] });
  expect(focused()).toBe("Remove filter Status: Packed");
  await press("Remove filter From: 24 Dec 2026");
  expect(value().from).toBeNull();
  expect(focused()).toBe("Remove filter Category: Lighting");
  await press("Remove filter Category: Lighting");
  await press("Remove filter Status: Packed");
  expect(value()).toEqual(NOTHING);
  expect(chipNames()).toEqual([]);
  expect(document.activeElement).toBe(filtersButton());
});

test("Clear filters beside the chips gives the focus to the Filters button", async () => {
  render(<List start={EVERYTHING} />);
  await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(value()).toEqual(NOTHING);
  expect(document.activeElement).toBe(filtersButton());
});

test("the count is said once for each settled change of the search or a filter", () => {
  const bar = (value: typeof NOTHING & { page?: number }, total: number, settled = true) => (
    <FilterBar
      filters={FILTERS}
      value={value}
      onChange={() => {}}
      onClear={() => {}}
      onClearSearch={() => {}}
      total={total}
      settled={settled}
      noun={["product", "products"]}
    />
  );
  const { rerender } = render(bar(NOTHING, 0, false));
  const status = screen.getByRole("status");
  rerender(bar(NOTHING, 1200));
  expect(status.textContent).toBe(""); // arriving isn't a change

  const lighting = { ...NOTHING, category: "c1" };
  rerender(bar(lighting, 1200, false));
  expect(status.textContent).toBe("");
  rerender(bar(lighting, 1200));
  expect(status.textContent).toBe("1,200 products found.");

  // another page or a background refresh says nothing
  const said = status.firstChild;
  rerender(bar({ ...lighting, page: 2 }, 1200, false));
  rerender(bar({ ...lighting, page: 2 }, 1201));
  expect(status.firstChild).toBe(said);
  expect(status.textContent).toBe("1,200 products found.");

  // the same count for another question is said again
  rerender(bar({ ...lighting, q: "led" }, 1200));
  expect(status.firstChild).not.toBe(said);
  rerender(bar({ ...lighting, q: "zzz" }, 0));
  expect(status.textContent).toBe("No products found.");
  expect(screen.getAllByRole("status")).toHaveLength(1);
});

test("a day in the address that doesn't exist can be seen and removed", async () => {
  render(<List start={{ ...NOTHING, from: "2026-13-45" }} />);
  await userEvent.click(filtersButton());
  await userEvent.click(screen.getByRole("button", { name: "Remove filter From: 2026-13-45" }));
  expect(value()).toEqual(NOTHING);
});
