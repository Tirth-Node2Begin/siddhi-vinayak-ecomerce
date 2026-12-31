// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Lookup } from "@/components/crm/lookup";

type Row = { id: string; name: string };
const ROWS: Row[] = ["Ravi Cables", "Ravi Lamps", "Meera Switches"].map((name) => ({ id: name, name }));
const find = vi.fn(async ({ q }: { q: string; pageSize: number }) => {
  const items = ROWS.filter((row) => row.name.toLowerCase().includes(q.toLowerCase()));
  return { items, page: 1, pageSize: 10, total: items.length };
});
const submit = vi.fn();
const add = vi.fn();

function Picker() {
  const [value, setValue] = useState<Row | null>(null);
  return (
    <form onSubmit={submit}>
      <Lookup
        aria-label="Vendor"
        placeholder="Search"
        value={value}
        onChange={setValue}
        queryKey={(search) => ["rows", search]}
        queryFn={find}
        text={(row) => row.name}
        option={(row) => row.name}
        none="No vendor matches."
        action={{ label: "Add new vendor", onSelect: add }}
      />
      <button>Save</button>
    </form>
  );
}

const field = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Vendor" });
const marked = () => screen.getByRole("option", { selected: true }).textContent;

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Picker />
    </QueryClientProvider>,
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("typing searches, arrows and Enter choose, and Enter never sends the form", async () => {
  const user = userEvent.setup();
  await user.type(field(), "ravi");
  // what the letters before found can't be chosen while the answer is on its way
  await user.keyboard("{Enter}");
  expect(field().value).toBe("ravi");
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(3));
  expect(marked()).toBe("Ravi Cables");
  await user.keyboard("{ArrowDown}{Enter}");
  expect(field().value).toBe("Ravi Lamps");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(document.activeElement).toBe(field());
  expect(submit).not.toHaveBeenCalled();
});

test("leaving without choosing brings back what was chosen; the last entry adds one", async () => {
  const user = userEvent.setup();
  await user.click(field());
  await user.click(await screen.findByRole("option", { name: "Meera Switches" }));
  await user.clear(field());
  await user.type(field(), "zz");
  await screen.findByText("No vendor matches.");
  await user.keyboard("{Escape}");
  expect(field().value).toBe("Meera Switches");
  await user.click(field());
  await user.keyboard("{ArrowUp}{Enter}");
  expect(add).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
});

test("a failed search says so and can be tried again", async () => {
  find.mockRejectedValueOnce(new Error("down"));
  const user = userEvent.setup();
  await user.click(field());
  await user.click(await screen.findByRole("button", { name: "Try again" }));
  await screen.findByRole("option", { name: "Ravi Cables" });
});
