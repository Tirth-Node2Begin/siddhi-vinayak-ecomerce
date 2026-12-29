// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { InventoryList } from "@/app/crm/(app)/inventory/inventory-list";
import { lastInventoryList } from "@/app/crm/(app)/inventory/last-list";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";
import { brand, category } from "./product-example";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getInventory: vi.fn(),
  getCategories: vi.fn(),
  getBrands: vi.fn(),
  getOrders: vi.fn(),
}));

const LIGHTING = "11111111-1111-4111-8111-111111111111";
const PHILIPS = "33333333-3333-4333-8333-333333333333";

const COIL: api.InventoryItem = {
  id: "v1",
  sku: "TST-COIL-90",
  variantLabel: "90 m",
  productId: "p1",
  productName: "Test Cable",
  modelNumber: null,
  brandName: "Philips",
  categoryName: "Lighting",
  unit: "COIL",
  gstRateBp: 1800,
  stockOnHand: 2,
  lowStockLevel: 3,
  status: "LOW",
};

const serve = (items: api.InventoryItem[], total = items.length) =>
  vi
    .mocked(api.getInventory)
    .mockImplementation(async ({ page = 1 }) => ({ items, page, pageSize: 25, total, counts: { low: 1, out: 0 } }));

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });

const lastQuery = () => vi.mocked(api.getInventory).mock.lastCall?.[0];
const params = () => Object.fromEntries(new URLSearchParams(location.search));

function show(address = "/crm/inventory/") {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <InventoryList />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
}
const row = () => screen.findByRole("link", { name: /Test Cable/ });

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}; // jsdom has none of these
  Element.prototype.hasPointerCapture = () => false;
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  serve([COIL]);
  vi.mocked(api.getCategories).mockResolvedValue([{ ...category(LIGHTING, "Lighting"), children: [] }]);
  vi.mocked(api.getBrands).mockResolvedValue([brand(PHILIPS, "Philips")]);
  vi.mocked(api.getOrders).mockResolvedValue({ items: [], page: 1, pageSize: 100, total: 0 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("a row shows the stock with its unit and leads to the history", async () => {
  show();
  const link = await row();
  expect(link.getAttribute("href")).toBe("/crm/inventory/view/?id=v1");
  const cells = within(link.closest("tr")!);
  cells.getByText("TST-COIL-90");
  cells.getByRole("cell", { name: "2 coils" });
  cells.getByRole("cell", { name: "Low stock" });
});

test("the address goes to the API as it is, and what it can't mean is left out", async () => {
  show(`/crm/inventory/?stock=low&q=TST&category=${LIGHTING}&brand=nonsense&sort=price&page=0`);
  await row();
  expect(lastQuery()).toEqual({ q: "TST", category: LIGHTING, brand: null, stock: "low", sort: "name:asc", page: 1 });
  expect(lastInventoryList()).toContain("/crm/inventory/?stock=low&q=TST");
  screen.getByRole("button", { name: "Remove filter Stock: Low and out of stock" });
  await screen.findByRole("button", { name: "Remove filter Category: Lighting" });
});

test("sorting and filters start at page 1, stock from the emptiest, and Back undoes them", async () => {
  const user = userEvent.setup();
  serve([COIL], 60);
  show("/crm/inventory/?q=TST&page=2");
  await row();
  await user.click(screen.getByRole("button", { name: "On hand" }));
  await waitFor(() => expect(params()).toEqual({ q: "TST", sort: "stockOnHand:asc" }));
  await user.click(screen.getByRole("button", { name: "On hand" }));
  await waitFor(() => expect(params()).toEqual({ q: "TST", sort: "stockOnHand:desc" }));

  await user.click(screen.getByRole("button", { name: /Filters/ }));
  screen.getByRole("combobox", { name: "Stock" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Out of stock" }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ stock: "out", page: 1 }));
  act(() => history.back());
  await waitFor(() => expect(params()).toEqual({ q: "TST", sort: "stockOnHand:desc" }));
});

test("no matches: clears the search and the filters", async () => {
  serve([]);
  show("/crm/inventory/?q=zzz&stock=out&sort=sku:asc");
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({ sort: "sku:asc" }));
  await screen.findByText("No items yet.");
});

test("a failed list can be tried again, a refused one can't", async () => {
  vi.mocked(api.getInventory).mockRejectedValueOnce(new Error("down"));
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load the inventory.");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await row();
  cleanup();

  vi.mocked(api.getInventory).mockRejectedValue(new ApiError(403, { code: "FORBIDDEN" }));
  show();
  await screen.findByText(/don't have access/);
});

test("nothing is asked for without permission", async () => {
  signIn(["dashboard.view"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getInventory).not.toHaveBeenCalled();
});
