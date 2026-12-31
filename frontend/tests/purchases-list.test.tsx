// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { lastPurchaseList } from "@/app/crm/(app)/purchases/last-list";
import { PurchasesList } from "@/app/crm/(app)/purchases/purchases-list";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/components/crm/crm-search", () => ({ CrmSearch: () => null }));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getPurchases: vi.fn(),
  getVendors: vi.fn(),
  getVendor: vi.fn(),
}));

const VENDOR = "11111111-1111-7111-8111-111111111111";
const OTHER = "22222222-2222-7222-8222-222222222222";
const PURCHASE: api.PurchaseListItem = {
  id: "p1",
  purchaseNumber: "PUR-000045",
  vendorId: VENDOR,
  vendorName: "Test Cables",
  vendorInvoiceNumber: "TC/7",
  vendorInvoiceDate: "2026-12-26",
  status: "DRAFT",
  totalPaise: 59000,
  receivedAt: null,
};

const serve = (items: api.PurchaseListItem[], total = items.length) =>
  vi.mocked(api.getPurchases).mockImplementation(async ({ page = 1 }) => ({ items, page, pageSize: 25, total }));
const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({ id: "s1", name: "Test Clerk", permissions } as never);
const lastQuery = () => vi.mocked(api.getPurchases).mock.lastCall?.[0];
const params = () => Object.fromEntries(new URLSearchParams(location.search));

function show(address = "/crm/purchases/") {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <PurchasesList />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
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
  serve([PURCHASE]);
  vi.mocked(api.getVendors).mockResolvedValue({
    items: [{ id: VENDOR, name: "Test Cables" } as api.Vendor],
    page: 1,
    pageSize: 100,
    total: 1,
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("a row shows the purchase and leads to it; what the address can't mean is left out", async () => {
  show("/crm/purchases/?q=TC&status=nonsense&vendor=x&from=2026-02-30&to=2026-12-31&page=0");
  const link = await screen.findByRole("link", { name: "PUR-000045" });
  expect(link.getAttribute("href")).toBe("/crm/purchases/view/?id=p1");
  const row = screen.getByRole("row", { name: /PUR-000045/ }).textContent;
  for (const text of ["Test Cables", "TC/7", "26-12-2026", "Draft", "₹590.00"]) expect(row).toContain(text);
  expect(lastQuery()).toEqual({
    ...{ q: "TC", status: null, vendor: null, from: null, to: "2026-12-31" },
    ...{ sort: "purchaseNumber:desc", page: 1 },
  });
  expect(lastPurchaseList()).toContain("/crm/purchases/?q=TC");
  expect(screen.getByRole("link", { name: "Add purchase" }).getAttribute("href")).toBe("/crm/purchases/new/");
});

test("sorting and filters go into the address, start at page 1, and Back undoes them", async () => {
  const user = userEvent.setup();
  serve([PURCHASE], 60);
  show("/crm/purchases/?q=TC&page=2");
  await screen.findByRole("link", { name: "PUR-000045" });
  await user.click(screen.getByRole("button", { name: "Total" }));
  await waitFor(() => expect(params()).toEqual({ q: "TC", sort: "totalPaise:desc" }));

  await user.click(screen.getByRole("button", { name: /Filters/ }));
  screen.getByRole("combobox", { name: "Vendor" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Test Cables" }));
  await waitFor(() => expect(params()).toEqual({ q: "TC", sort: "totalPaise:desc", vendor: VENDOR }));
  await waitFor(() => expect(lastQuery()).toMatchObject({ vendor: VENDOR, page: 1 }));
  act(() => history.back());
  await waitFor(() => expect(params()).toEqual({ q: "TC", sort: "totalPaise:desc" }));
  act(() => history.back());
  await waitFor(() => expect(params()).toEqual({ q: "TC", page: "2" }));
});

test("a vendor that isn't in the first hundred keeps its name", async () => {
  vi.mocked(api.getVendor).mockResolvedValue({ id: OTHER, name: "Zenith Wires" } as api.VendorDetail);
  show(`/crm/purchases/?vendor=${OTHER}`);
  expect(await screen.findByRole("button", { name: "Remove filter Vendor: Zenith Wires" })).toBeTruthy();
});

test("nothing found, nothing yet, and someone who may only look", async () => {
  serve([]);
  show("/crm/purchases/?q=zzz&status=DRAFT&sort=totalPaise:asc");
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({ sort: "totalPaise:asc" }));
  await screen.findByText("No purchases yet.");
  expect(screen.getAllByRole("link", { name: "Add purchase" })).toHaveLength(1);
  cleanup();

  signIn(["purchases.view"]);
  show();
  await screen.findByText("No purchases yet.");
  expect(screen.queryByRole("link", { name: "Add purchase" })).toBeNull();
  cleanup();

  vi.mocked(api.getPurchases).mockClear();
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  show();
  expect(await screen.findByText(/You don't have access/)).toBeTruthy();
  expect(api.getPurchases).not.toHaveBeenCalled();
});
