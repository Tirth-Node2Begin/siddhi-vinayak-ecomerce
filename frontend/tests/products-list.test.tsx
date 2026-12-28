// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OrdersList } from "@/app/crm/(app)/orders/orders-list";
import { lastProductList } from "@/app/crm/(app)/products/last-list";
import { ProductsList } from "@/app/crm/(app)/products/products-list";
import { CrmSearch } from "@/components/crm/crm-search";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getProducts: vi.fn(),
  getCategories: vi.fn(),
  getBrands: vi.fn(),
  getOrders: vi.fn(),
  getVendors: vi.fn(),
}));

const LIGHTING = "11111111-1111-4111-8111-111111111111";
const STREET = "22222222-2222-4222-8222-222222222222";
const PHILIPS = "33333333-3333-4333-8333-333333333333";
const GONE = "44444444-4444-4444-8444-444444444444";

const LIGHT: api.ProductListItem = {
  id: "p1",
  name: "Test LED Street Light",
  modelNumber: "TSL-2",
  brandName: "Philips",
  categoryName: "Street lights",
  photoUrl: "/media/products/abc.webp",
  variantCount: 2,
  state: "draft",
  updatedAt: "2026-12-24T10:12:00Z",
};

/** Answers with these products, 25 to a page. */
const serve = (items: api.ProductListItem[], total = items.length) =>
  vi.mocked(api.getProducts).mockImplementation(async ({ page = 1 }) => ({ items, page, pageSize: 25, total }));

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });

const lastQuery = () => vi.mocked(api.getProducts).mock.lastCall?.[0];
const params = () => Object.fromEntries(new URLSearchParams(location.search));

function show(address = "/crm/products/", ui = <ProductsList />) {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>{ui}</NuqsAdapter>
    </QueryClientProvider>,
  );
}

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
  signIn(DEFAULT_ROLES["Store / Inventory"]);
  serve([LIGHT]);
  const entry = (id: string, name: string) => ({ id, name, slug: name.toLowerCase(), isActive: true });
  vi.mocked(api.getCategories).mockResolvedValue([
    { ...entry(LIGHTING, "Lighting"), children: [entry(STREET, "Street lights")] },
  ]);
  vi.mocked(api.getBrands).mockResolvedValue([entry(PHILIPS, "Philips")]);
  vi.mocked(api.getOrders).mockResolvedValue({ items: [], page: 1, pageSize: 100, total: 0 });
  vi.mocked(api.getVendors).mockResolvedValue({ items: [], page: 1, pageSize: 25, total: 0 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("a row shows the product and leads to it", async () => {
  const { container } = show();
  const link = await screen.findByRole("link", { name: /Test LED Street Light/ });
  expect(link.getAttribute("href")).toBe("/crm/products/view/?id=p1");
  expect(link.textContent).toContain("TSL-2");
  expect(container.querySelector("img")?.getAttribute("src")).toBe("/media/products/abc-320.webp");
  expect(screen.getByRole("cell", { name: "Draft" })).toBeTruthy();
  expect(screen.getByRole("link", { name: "Add product" }).getAttribute("href")).toBe("/crm/products/new/");
});

test("the address goes to the API as it is, and what it can't mean is left out", async () => {
  show(`/crm/products/?q=TSL-100&category=${GONE}&brand=nonsense&state=nonsense&sort=price&page=0`);
  await screen.findByRole("link", { name: /Test LED/ });
  expect(lastQuery()).toEqual({
    q: "TSL-100",
    category: GONE,
    brand: null,
    state: null,
    sort: "updatedAt:desc",
    page: 1,
  });
  expect(lastProductList()).toContain("/crm/products/?q=TSL-100");
  await userEvent.click(screen.getByRole("button", { name: /Filters/ }));
  expect(screen.getByRole("combobox", { name: "Category" }).textContent).toBe("Unknown");
});

test("a filter and the sorting go into the address, start at page 1, and Back undoes them", async () => {
  const user = userEvent.setup();
  serve([LIGHT], 60);
  show("/crm/products/?q=TSL&page=2");
  await screen.findByRole("link", { name: /Test LED/ });
  await user.click(screen.getByRole("button", { name: "Product" }));
  await waitFor(() => expect(params()).toEqual({ q: "TSL", sort: "name:asc" }));

  await user.click(screen.getByRole("button", { name: /Filters/ }));
  expect(screen.getByRole("combobox", { name: "State" }).textContent).toBe("All except archived");
  screen.getByRole("combobox", { name: "Category" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "All categories",
    "Lighting (all)",
    "Lighting › Street lights",
  ]);
  await user.click(screen.getByRole("option", { name: "Lighting (all)" }));
  await waitFor(() => expect(params()).toEqual({ q: "TSL", sort: "name:asc", category: LIGHTING }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ category: LIGHTING, page: 1 }));

  act(() => history.back());
  await waitFor(() => expect(params()).toEqual({ q: "TSL", sort: "name:asc" }));
  act(() => history.back());
  await waitFor(() => expect(params()).toEqual({ q: "TSL", page: "2" }));
  // the filters are still open, and the list beside them can be used
  expect(screen.getByRole("dialog", { name: "Filters" })).toBeTruthy();
  await screen.findByRole("button", { name: "Page 2", current: "page" });
});

test("search and filters are cleared on their own", async () => {
  const user = userEvent.setup();
  show("/crm/products/?q=TSL&state=archived&page=2");
  await user.click(await screen.findByRole("button", { name: "Clear search" }));
  await waitFor(() => expect(params()).toEqual({ state: "archived" }));
  cleanup();

  show("/crm/products/?q=TSL&state=archived&page=2");
  await user.click(screen.getByRole("button", { name: /Filters/ }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Clear filters" }));
  await waitFor(() => expect(params()).toEqual({ q: "TSL" }));
});

test("an empty catalogue offers to add a product, but only to who may", async () => {
  serve([]);
  show();
  await screen.findByText("No products yet.");
  expect(screen.getAllByRole("link", { name: "Add product" })).toHaveLength(1);
  cleanup();

  signIn(DEFAULT_ROLES["Sales / Orders"]);
  show();
  await screen.findByText("No products yet.");
  expect(screen.queryByRole("link", { name: "Add product" })).toBeNull();
});

test("no matches: clears the search and the filters", async () => {
  serve([]);
  show("/crm/products/?q=zzz&state=draft&sort=name:asc");
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({ sort: "name:asc" }));
});

test("orders, no matches: the button says that the search goes too", async () => {
  show("/crm/orders/?q=zzz&status=PACKED&sort=totalPaise:desc", <OrdersList />);
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({ sort: "totalPaise:desc" }));
});

test("a new filter has its count said when the answer is there", async () => {
  const user = userEvent.setup();
  show("/crm/products/?state=draft");
  await screen.findByRole("link", { name: /Test LED/ });
  expect(screen.getByRole("status").textContent).toBe("");
  serve([]);
  await user.click(screen.getByRole("button", { name: "Remove filter State: Draft" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("No products found."));
});

test("the open page looks different from its neighbours and from Previous and Next", async () => {
  serve([LIGHT], 60);
  show("/crm/products/?page=2");
  const open = await screen.findByRole("button", { name: "Page 2", current: "page" });
  expect(open.className).toMatch(/bg-crm-action.*font-semibold|font-semibold.*bg-crm-action/);
  for (const name of ["Page 1", "Page 3", "Previous", "Next"]) {
    const other = screen.getByRole("button", { name });
    expect(other.className).not.toContain("bg-crm-action");
    expect(other.getAttribute("aria-current")).toBeNull();
  }
  expect(screen.getByRole("button", { name: "Page 1" }).className).toContain("font-normal");
});

test("a page past the end leads back to page 1", async () => {
  serve([], 30);
  show("/crm/products/?page=9&state=draft");
  await userEvent.click(await screen.findByRole("button", { name: "Go to page 1" }));
  await waitFor(() => expect(params()).toEqual({ state: "draft" }));
});

test("a failed list can be tried again", async () => {
  vi.mocked(api.getProducts).mockRejectedValueOnce(new Error("down"));
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load the products.");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("link", { name: /Test LED/ });
});

test("nothing is asked for before the session is there, or without permission", async () => {
  vi.mocked(api.getMe).mockReturnValue(new Promise(() => {}));
  show();
  expect(screen.queryByRole("link", { name: "Add product" })).toBeNull();
  expect(api.getProducts).not.toHaveBeenCalled();
  cleanup();

  signIn(["dashboard.view"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getProducts).not.toHaveBeenCalled();
});

test("quick links: the server finds a product by SKU while typing", async () => {
  const user = userEvent.setup();
  show("/crm/", <CrmSearch />);
  await waitFor(() => expect(api.getOrders).toHaveBeenCalled());
  await user.keyboard("{Control>}k{/Control}");
  await user.keyboard("T");
  await new Promise((resolve) => setTimeout(resolve, 350));
  expect(api.getProducts).not.toHaveBeenCalled(); // one letter finds half the catalogue

  await user.keyboard("SL-100");
  expect(screen.getByRole("status").textContent).toBe("Searching…");
  const group = await screen.findByRole("group", { name: "Products" });
  expect(within(group).getByRole("option").getAttribute("href")).toBe("/crm/products/view/?id=p1");
  expect(vi.mocked(api.getProducts).mock.calls).toEqual([[{ q: "TSL-100", pageSize: 5 }]]);

  // the next letter takes the old answer away at once, so Enter can't open it
  await user.keyboard("x");
  expect(screen.queryByRole("group", { name: "Products" })).toBeNull();
});

test("quick links follow the permissions", async () => {
  signIn(["dashboard.view"]);
  show("/crm/", <CrmSearch />);
  await userEvent.keyboard("{Control>}k{/Control}");
  await screen.findByRole("option", { name: "Dashboard" });
  await userEvent.keyboard("Light");
  await new Promise((resolve) => setTimeout(resolve, 350));
  expect(screen.getByRole("status").textContent).toBe("Nothing found for “Light”.");
  for (const ask of [api.getProducts, api.getOrders, api.getVendors]) expect(ask).not.toHaveBeenCalled();
});
