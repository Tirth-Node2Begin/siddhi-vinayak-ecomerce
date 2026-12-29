// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { lastRetailerList } from "@/app/crm/(app)/retailers/last-list";
import { RetailersList } from "@/app/crm/(app)/retailers/retailers-list";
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
  getRetailers: vi.fn(),
  getCustomers: vi.fn(),
  getProducts: vi.fn(),
  getOrders: vi.fn(),
  getVendors: vi.fn(),
}));

const DEMO: api.RetailerListItem = {
  id: "22222222-2222-7222-8222-222222222222",
  userId: "11111111-1111-7111-8111-111111111111",
  businessName: "Demo Switch House",
  contactName: "Ravi Demo",
  mobile: "+919000000207",
  city: "Surat",
  stateCode: "24",
  panMasked: "DEMOH****H",
  status: "PENDING",
  submittedAt: "2026-12-24T10:05:00.000Z",
};

const serve = (items: api.RetailerListItem[], total = items.length) =>
  vi.mocked(api.getRetailers).mockImplementation(async ({ page = 1 }) => ({
    items,
    cities: ["New Delhi", "Surat"],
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

const lastQuery = () => vi.mocked(api.getRetailers).mock.lastCall?.[0];
const params = () => Object.fromEntries(new URLSearchParams(location.search));

function show(address = "/crm/retailers/") {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <RetailersList />
      </NuqsAdapter>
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
  signIn(DEFAULT_ROLES.Manager);
  serve([DEMO]);
  const nothing = { items: [], page: 1, pageSize: 25, total: 0 };
  vi.mocked(api.getCustomers).mockResolvedValue({ ...nothing, cities: [], maxOrderCount: 0 });
  vi.mocked(api.getProducts).mockResolvedValue(nothing);
  vi.mocked(api.getOrders).mockResolvedValue(nothing);
  vi.mocked(api.getVendors).mockResolvedValue(nothing);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("a row shows the application and leads to it by the profile ID", async () => {
  show();
  const link = await screen.findByRole("link", { name: /Demo Switch House/ });
  expect(link.getAttribute("href")).toBe(`/crm/retailers/view/?id=${DEMO.id}`);
  expect(link.textContent).toContain("Ravi Demo");
  for (const name of ["Surat, Gujarat", "DEMOH****H", "24-12-2026 15:35", "Pending", "+91 90000 00207"]) {
    expect(screen.getByRole("cell", { name })).toBeTruthy();
  }
});

test("the status in the address is the filter, and Back finds the list as it was", async () => {
  show("/crm/retailers/?status=PENDING");
  await screen.findByRole("link", { name: /Demo Switch/ });
  expect(lastQuery()).toEqual({ q: "", status: "PENDING", city: null, from: null, to: null, page: 1 });
  expect(lastRetailerList()).toBe("/crm/retailers/?status=PENDING");
  await userEvent.click(screen.getByRole("button", { name: "Remove filter Status: Pending" }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ status: null }));
});

test("what the address can't mean is left out", async () => {
  show("/crm/retailers/?q=demo&status=nonsense&page=0");
  await screen.findByRole("link", { name: /Demo Switch/ });
  expect(lastQuery()).toEqual({ q: "demo", status: null, city: null, from: null, to: null, page: 1 });
});

test("a filter starts at page 1 and keeps the search", async () => {
  const user = userEvent.setup();
  serve([DEMO], 60);
  show("/crm/retailers/?q=demo&page=2");
  await screen.findByRole("link", { name: /Demo Switch/ });
  await user.click(screen.getByRole("button", { name: /Filters/ }));
  within(screen.getByRole("dialog", { name: "Filters" }))
    .getByRole("combobox", { name: "Status" })
    .focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Suspended" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", status: "SUSPENDED" }));
});

test("City combines with status and search, resets pagination and can be removed independently", async () => {
  const user = userEvent.setup();
  serve([DEMO], 60);
  show("/crm/retailers/?q=demo&status=PENDING&page=2");
  await screen.findByRole("link", { name: /Demo Switch/ });
  await user.click(screen.getByRole("button", { name: /Filters/ }));
  await user.type(screen.getByRole("combobox", { name: "City" }), "DEL");
  expect(screen.queryByRole("option", { name: "Surat" })).toBeNull();
  await user.keyboard("{Enter}");
  await waitFor(() => expect(params()).toEqual({ q: "demo", status: "PENDING", city: "New Delhi" }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ q: "demo", status: "PENDING", city: "New Delhi", page: 1 }));
  await user.click(screen.getByRole("button", { name: "Show 60 retailers" }));
  await user.click(screen.getByRole("button", { name: "Remove filter City: New Delhi" }));
  await waitFor(() => expect(params()).toEqual({ q: "demo", status: "PENDING" }));
});

test("submission dates combine with city and can be cleared from the filter menu", async () => {
  const user = userEvent.setup();
  show("/crm/retailers/?city=Surat&from=2026-12-01");
  await screen.findByRole("link", { name: /Demo Switch/ });
  await user.click(screen.getByRole("button", { name: /Filters/ }));
  fireEvent.change(screen.getByLabelText("Submitted to"), { target: { value: "2026-12-24" } });
  await waitFor(() => expect(lastQuery()).toMatchObject({ city: "Surat", from: "2026-12-01", to: "2026-12-24" }));
  await user.click(
    within(screen.getByRole("dialog", { name: "Filters" })).getByRole("button", { name: "Clear filters" }),
  );
  await waitFor(() => expect(params()).toEqual({}));
});

test("nobody applied, no match, and a page past the end are told apart", async () => {
  serve([]);
  show();
  await screen.findByText("No applications yet.");
  cleanup();

  show("/crm/retailers/?city=Surat");
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({}));
  cleanup();

  serve([], 30);
  show("/crm/retailers/?page=9&status=PENDING");
  await userEvent.click(await screen.findByRole("button", { name: "Go to page 1" }));
  await waitFor(() => expect(params()).toEqual({ status: "PENDING" }));
});

test("a failed list says its reference and can be tried again", async () => {
  vi.mocked(api.getRetailers).mockRejectedValueOnce(new ApiError(500, { requestId: "ref-1" }));
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("ref-1");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("link", { name: /Demo Switch/ });
});

test("nothing is asked for before the login is known, or without permission", async () => {
  vi.mocked(api.getMe).mockReturnValue(new Promise(() => {}));
  show();
  expect(api.getRetailers).not.toHaveBeenCalled();
  cleanup();

  signIn(DEFAULT_ROLES["Store / Inventory"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getRetailers).not.toHaveBeenCalled();
});

test("a refusal by the server shows that the page isn't allowed", async () => {
  vi.mocked(api.getRetailers).mockRejectedValue(new ApiError(403, { code: "FORBIDDEN" }));
  show();
  await screen.findByText(/don't have access/);
});
