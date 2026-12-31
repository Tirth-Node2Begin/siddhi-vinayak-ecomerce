// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CustomersList } from "@/app/crm/(app)/customers/customers-list";
import { lastCustomerList } from "@/app/crm/(app)/customers/last-list";
import { ApiError } from "@/lib/api-client";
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
  getCustomers: vi.fn(),
  getOrders: vi.fn(),
  getVendors: vi.fn(),
}));

const RAVI: api.CustomerListItem = {
  id: "11111111-1111-7111-8111-111111111111",
  type: "RETAILER",
  name: "Ravi Demo",
  businessName: "Demo Switch House",
  mobile: "+919000000207",
  email: "ravi.demo@example.com",
  city: "Surat",
  accountStatus: "ACTIVE",
  retailerStatus: "PENDING",
  createdAt: "2026-12-24T20:05:00.000Z",
  orderCount: 0,
};
const ASHA: api.CustomerListItem = {
  ...RAVI,
  id: "55555555-5555-7555-8555-555555555555",
  type: "CUSTOMER",
  name: "Asha Demo",
  businessName: null,
  mobile: null,
  email: "asha.demo@example.com",
  city: null,
  accountStatus: "DISABLED",
  retailerStatus: null,
  orderCount: 1,
};

const serve = (items: api.CustomerListItem[], total = items.length) =>
  vi.mocked(api.getCustomers).mockImplementation(async ({ page = 1 }) => ({
    items,
    cities: ["New Delhi", "Surat"],
    maxOrderCount: 12,
    page,
    pageSize: 25,
    total,
  }));

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });

const lastQuery = () => vi.mocked(api.getCustomers).mock.lastCall?.[0];
const params = () => Object.fromEntries(new URLSearchParams(location.search));

function show(address = "/crm/customers/") {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <CustomersList />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
  return client;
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
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  serve([RAVI, ASHA]);
  vi.mocked(api.getOrders).mockResolvedValue({ items: [], page: 1, pageSize: 100, total: 0 });
  vi.mocked(api.getVendors).mockResolvedValue({ items: [], page: 1, pageSize: 25, total: 0 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("a row shows who it is and leads to the customer by the user's ID", async () => {
  show();
  const ravi = await screen.findByRole("link", { name: /Ravi Demo/ });
  expect(ravi.getAttribute("href")).toBe(`/crm/customers/view/?id=${RAVI.id}`);
  expect(ravi.textContent).toContain("Demo Switch House");
  const cells = (link: HTMLElement) =>
    within(link.closest("tr")!)
      .getAllByRole("cell")
      .slice(1)
      .map((cell) => cell.textContent);
  // the joined date is the one in India
  expect(cells(ravi)).toEqual(["Retailer", "+91 90000 00207ravi.demo@example.com", "Surat", "25-12-2026", "0 orders"]);
  // the login that is off is said by name, and only then
  const asha = screen.getByRole("link", { name: /Asha Demo/ });
  expect(asha.textContent).toContain("Account disabled");
  expect(ravi.textContent).not.toContain("Account");
  expect(cells(asha)).toEqual(["Customer", "asha.demo@example.com", "–", "25-12-2026", "1 order"]);
});

test("the address goes to the API as it is, and what it can't mean is left out", async () => {
  show("/crm/customers/?q=ravi&type=nonsense&sort=email&page=0");
  await screen.findByRole("link", { name: /Ravi/ });
  expect(lastQuery()).toEqual({
    q: "ravi",
    type: null,
    city: null,
    from: null,
    to: null,
    minOrders: null,
    maxOrders: null,
    sort: "createdAt:desc",
    page: 1,
  });
  expect(lastCustomerList()).toContain("/crm/customers/?q=ravi");
});

test("a filter, the sorting and the page go into the address, and Back undoes them", async () => {
  const user = userEvent.setup();
  serve([RAVI], 60);
  show("/crm/customers/?q=demo&page=2");
  await screen.findByRole("link", { name: /Ravi/ });
  await user.click(screen.getByRole("button", { name: "Name" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", sort: "name:asc" }));
  await user.click(screen.getByRole("button", { name: "Orders" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", sort: "orderCount:desc" }));

  await user.click(await screen.findByRole("button", { name: "Page 3" }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ sort: "orderCount:desc", page: 3 }));

  await user.click(screen.getByRole("button", { name: /Filters/ }));
  screen.getByRole("combobox", { name: "Type" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "All customers",
    "Customer",
    "Retailer",
  ]);
  await user.click(screen.getByRole("option", { name: "Retailer" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", sort: "orderCount:desc", type: "RETAILER" }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ type: "RETAILER", page: 1 }));

  act(() => history.back());
  await waitFor(() => expect(params()).toEqual({ q: "demo", sort: "orderCount:desc", page: "3" }));
});

test("City offers choices beyond this page and keeps the search and type when selected or removed", async () => {
  const user = userEvent.setup();
  serve([RAVI], 60);
  show("/crm/customers/?q=demo&type=RETAILER&page=2");
  await screen.findByRole("link", { name: /Ravi/ });
  await user.click(screen.getByRole("button", { name: /Filters/ }));
  await user.type(screen.getByRole("combobox", { name: "City" }), "del");
  expect(screen.queryByRole("option", { name: "Surat" })).toBeNull();
  await user.click(screen.getByRole("option", { name: "New Delhi" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", type: "RETAILER", city: "New Delhi" }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ type: "RETAILER", city: "New Delhi", page: 1 }));
  await user.click(screen.getByRole("button", { name: /Show 60 customers/ }));
  await user.click(screen.getByRole("button", { name: "Remove filter City: New Delhi" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", type: "RETAILER" }));
});

test("joining dates and both order handles filter from page one and clear together", async () => {
  const user = userEvent.setup();
  serve([RAVI], 60);
  show("/crm/customers/?q=demo&page=2");
  await screen.findByRole("link", { name: /Ravi/ });
  await user.click(screen.getByRole("button", { name: /Filters/ }));
  fireEvent.change(screen.getByLabelText("Joined from"), { target: { value: "2026-12-01" } });
  fireEvent.change(screen.getByLabelText("Joined to"), { target: { value: "2026-12-24" } });
  screen.getByRole("slider", { name: "Minimum orders" }).focus();
  await user.keyboard("{ArrowRight}");
  screen.getByRole("slider", { name: "Maximum orders" }).focus();
  await user.keyboard("{ArrowLeft}");
  await waitFor(() =>
    expect(lastQuery()).toMatchObject({
      q: "demo",
      page: 1,
      from: "2026-12-01",
      to: "2026-12-24",
      minOrders: 1,
      maxOrders: 11,
    }),
  );
  await user.click(screen.getByRole("button", { name: /Show 60 customers/ }));
  await user.click(screen.getByRole("button", { name: /Remove filter Orders/ }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", from: "2026-12-01", to: "2026-12-24" }));
  await user.click(screen.getByRole("button", { name: "Clear filters" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo" }));
});

test("search and filter are cleared on their own", async () => {
  const user = userEvent.setup();
  show("/crm/customers/?q=demo&type=RETAILER&page=2");
  await user.click(await screen.findByRole("button", { name: "Clear search" }));
  await waitFor(() => expect(params()).toEqual({ type: "RETAILER" }));
  cleanup();

  show("/crm/customers/?q=demo&type=RETAILER&page=2");
  await user.click(await screen.findByRole("button", { name: "Remove filter Type: Retailer" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo" }));
});

test("no customers at all, no matches and a page past the end say different things", async () => {
  serve([]);
  show();
  await screen.findByText("No customers yet.");
  cleanup();

  show("/crm/customers/?city=Surat&sort=name:asc");
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({ sort: "name:asc" }));
  cleanup();

  serve([], 30);
  show("/crm/customers/?page=9&type=RETAILER");
  await userEvent.click(await screen.findByRole("button", { name: "Go to page 1" }));
  await waitFor(() => expect(params()).toEqual({ type: "RETAILER" }));
});

test("a failed list shows the reference and can be tried again", async () => {
  vi.mocked(api.getCustomers).mockRejectedValueOnce(new ApiError(500, { requestId: "req-7" }));
  show();
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("Couldn't load the customers.");
  expect(alert.textContent).toContain("req-7");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("link", { name: /Ravi/ });
});

test("nothing is asked for before the session is there, or without permission", async () => {
  vi.mocked(api.getMe).mockReturnValue(new Promise(() => {}));
  show();
  expect(api.getCustomers).not.toHaveBeenCalled();
  cleanup();

  signIn(DEFAULT_ROLES["Store / Inventory"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getCustomers).not.toHaveBeenCalled();
});

test("a refusal by the server takes the loaded rows away", async () => {
  const client = show();
  await screen.findByRole("link", { name: /Ravi/ });
  vi.mocked(api.getCustomers).mockRejectedValue(new ApiError(403, { code: "FORBIDDEN" }));
  await act(() => client.invalidateQueries({ queryKey: ["crm", "customers"] }));
  await screen.findByText(/don't have access/);
  expect(screen.queryByText(/Ravi/)).toBeNull();
});
