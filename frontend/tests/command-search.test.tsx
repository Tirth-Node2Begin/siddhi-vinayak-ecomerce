// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CommandSearch, type SearchGroup } from "@/components/crm/command-search";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));

const GROUPS: SearchGroup[] = [
  {
    label: "Pages",
    links: [
      { href: "#orders", label: "Orders" },
      { href: "#stock", label: "Stock" },
    ],
  },
  {
    label: "Orders",
    codes: true,
    links: [
      { href: "#order-1", label: "SV-000318", hint: "Ravi Shah, +91 98250 12345" },
      { href: "#order-2", label: "SV-000317", hint: "Meena Patel, +91 97240 67890" },
    ],
  },
];

beforeEach(() => {
  location.hash = "";
  Element.prototype.scrollIntoView = () => {}; // jsdom has none
});
afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
});

test.each([
  ["/crm/orders/", "orders"],
  ["/crm/products/", "products"],
  ["/crm/enquiries/", "enquiries"],
  ["/crm/customers/", "customers"],
  ["/crm/retailers/", "retailers"],
  ["/crm/inventory/", "inventory"],
  ["/crm/purchases/", "purchases"],
  ["/crm/vendors/", "vendors"],
])("Ctrl K searches the full list at %s and keeps other filters", async (path, list) => {
  history.replaceState(null, "", path + "?q=old&page=3&sort=name");
  const user = userEvent.setup();
  render(<CommandSearch page query="old" groups={GROUPS} />);
  await user.keyboard("{Control>}k{/Control}");
  const field = screen.getByRole<HTMLInputElement>("combobox");
  expect(field.value).toBe("old");
  await user.clear(field);
  await user.keyboard("Ravi & Co");
  const option = screen.getByRole("option", { selected: true });
  expect(option.textContent).toContain(`Search ${list}`);
  expect(option.getAttribute("href")).toBe(path + "?q=Ravi+%26+Co&sort=name");

  // an emptied field shows the whole list, not the first page of the menu
  await user.clear(field);
  expect(screen.getByRole("option", { selected: true }).getAttribute("href")).toBe(path + "?sort=name");
});

const dialog = () => screen.queryByRole("dialog", { name: "Search" });
const marked = () => screen.getByRole("option", { selected: true }).textContent;

test("Ctrl K, arrows and Enter: opens the marked link", async () => {
  const user = userEvent.setup();
  render(<CommandSearch groups={GROUPS} />);
  await user.keyboard("{Control>}k{/Control}");
  expect(dialog()).not.toBeNull();
  expect(marked()).toBe("Orders");

  // past the first one to the last, and round again
  await user.keyboard("{ArrowUp}");
  expect(marked()).toContain("SV-000317");
  await user.keyboard("{ArrowDown}{ArrowDown}");
  expect(marked()).toBe("Stock");

  const field = screen.getByRole("combobox");
  expect(document.activeElement).toBe(field);
  expect(document.getElementById(field.getAttribute("aria-activedescendant")!)?.textContent).toBe("Stock");

  await user.keyboard("{Enter}");
  expect(location.hash).toBe("#stock");
  expect(dialog()).toBeNull();
});

test("/ opens it, but not while someone types in a field", async () => {
  const user = userEvent.setup();
  render(
    <>
      <input aria-label="Note" />
      <CommandSearch groups={GROUPS} />
    </>,
  );
  const note = screen.getByRole<HTMLInputElement>("textbox", { name: "Note" });
  await user.type(note, "a/b");
  expect(note.value).toBe("a/b");
  expect(dialog()).toBeNull();

  await user.tab();
  await user.keyboard("/");
  expect(dialog()).not.toBeNull();
  expect(screen.getByRole<HTMLInputElement>("combobox").value).toBe("");
});

test("finds by name and by phone number without spaces, and marks the first hit", async () => {
  const user = userEvent.setup();
  render(<CommandSearch groups={GROUPS} />);
  await user.keyboard("{Control>}k{/Control}{ArrowDown}{ArrowDown}");
  await user.keyboard("9724067890");
  expect(screen.getAllByRole("option")).toHaveLength(1);
  expect(marked()).toContain("SV-000317");

  await user.clear(screen.getByRole("combobox"));
  await user.keyboard("shah ravi{Enter}");
  expect(location.hash).toBe("#order-1");
});

test("nothing found", async () => {
  const user = userEvent.setup();
  render(<CommandSearch groups={GROUPS} />);
  await user.keyboard("{Control>}k{/Control}");
  await user.keyboard("zzz{ArrowDown}{Enter}");
  expect(screen.getByRole("status").textContent).toBe("Nothing found for “zzz”.");
  expect(screen.queryAllByRole("option")).toHaveLength(0);
  expect(dialog()).not.toBeNull();
});

test("what the server found stays, although the link doesn't contain the text", async () => {
  const user = userEvent.setup();
  const links = [{ href: "#light", label: "Test LED Street Light" }];
  const onType = vi.fn();
  render(<CommandSearch groups={[...GROUPS, { label: "Products", found: true, links }]} onType={onType} />);
  await user.keyboard("{Meta>}k{/Meta}");
  await user.keyboard("TSL-100");
  expect(onType).toHaveBeenLastCalledWith("TSL-100");
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Test LED Street Light"]);
  await user.keyboard("{Escape}");
  expect(onType).toHaveBeenLastCalledWith("");
});

test("Escape gives the focus back, and the next search starts empty", async () => {
  const user = userEvent.setup();
  render(<CommandSearch groups={GROUPS} />);
  await user.tab();
  const button = document.activeElement;
  await user.keyboard("{Enter}");
  await user.keyboard("stock{Escape}");
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button);
  await user.keyboard("{Enter}");
  expect(screen.getAllByRole("option")).toHaveLength(4);
});
