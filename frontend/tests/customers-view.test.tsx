// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rememberCustomerList } from "@/app/crm/(app)/customers/last-list";
import { CustomerView } from "@/app/crm/(app)/customers/view/customer-view";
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
  getCustomer: vi.fn(),
  getOrders: vi.fn(),
  getVendors: vi.fn(),
}));

const PROFILE = "22222222-2222-7222-8222-222222222222";
const RAVI: api.CustomerDetail = {
  id: "11111111-1111-7111-8111-111111111111",
  type: "RETAILER",
  name: "Ravi Demo",
  email: "ravi.demo@example.com",
  emailVerifiedAt: null,
  mobile: "+919000000207",
  mobileVerifiedAt: "2026-12-24T10:05:00.000Z",
  accountStatus: "ACTIVE",
  createdAt: "2026-12-24T10:05:00.000Z",
  retailer: {
    profileId: PROFILE,
    businessName: "Demo Switch House",
    status: "PENDING",
    submittedAt: "2026-12-24T10:05:00.000Z",
  },
  addresses: [],
  orderCount: 0,
  orders: { items: [], page: 1, pageSize: 25, total: 0 },
};
const SHOP: api.CustomerAddress = {
  id: "a1",
  label: "Shop",
  contactName: "Ravi Demo",
  mobile: "+919000000207",
  line1: "27 Sample Street",
  line2: "Varachha",
  landmark: null,
  city: "Surat",
  stateCode: "24",
  pincode: "395006",
  isDefault: true,
};
const order = (n: number): api.CustomerOrder => ({
  id: `o${n}`,
  orderNumber: `SV-00000${n}`,
  createdAt: "2026-12-24T10:12:00.000Z",
  status: "DISPATCHED",
  paymentStatus: "UNPAID",
  totalPaise: 12345650,
});

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });

function show(address = `/crm/customers/view/?id=${RAVI.id}`) {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <CustomerView />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
  return client;
}
const heading = () => screen.findByRole("heading", { level: 1, name: "Ravi Demo" });

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}; // jsdom has none of these
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  vi.mocked(api.getCustomer).mockResolvedValue(RAVI);
  vi.mocked(api.getOrders).mockResolvedValue({ items: [], page: 1, pageSize: 100, total: 0 });
  vi.mocked(api.getVendors).mockResolvedValue({ items: [], page: 1, pageSize: 25, total: 0 });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

test("a retailer without addresses or orders: contact, application, and the way back", async () => {
  rememberCustomerList("type=RETAILER&page=2");
  show();
  await heading();
  expect(api.getCustomer).toHaveBeenCalledWith(RAVI.id, 1);
  expect(document.title).toBe("Ravi Demo | Siddhi Vinayak CRM");
  const link = (name: string | RegExp) => screen.getByRole("link", { name }).getAttribute("href");
  expect(link("Customers")).toBe("/crm/customers/?type=RETAILER&page=2");
  expect(link("+91 90000 00207")).toBe("tel:+919000000207");
  expect(link("ravi.demo@example.com")).toBe("mailto:ravi.demo@example.com");
  const value = (name: string) => screen.getByText(name, { selector: "dt" }).nextElementSibling?.textContent;
  expect(value("Mobile")).toMatch(/00207Verified$/);
  expect(value("Email")).toMatch(/Not verified$/);
  expect(value("Account")).toBe("Active");
  expect(value("Approval")).toBe("Pending");
  // the application has an ID of its own
  expect(link("Open application")).toBe(`/crm/retailers/view/?id=${PROFILE}`);
  screen.getByText("No saved addresses yet.");
  screen.getByText("No orders yet.");
  rememberCustomerList("");
});

test("a customer has no application, and a login that is off is said beside the name", async () => {
  vi.mocked(api.getCustomer).mockResolvedValue({
    ...RAVI,
    type: "CUSTOMER",
    retailer: null,
    mobile: null,
    accountStatus: "DISABLED",
  });
  show();
  await heading();
  screen.getByText("Account disabled");
  expect(screen.queryByText("Mobile")).toBeNull();
  expect(screen.queryByText("Retailer application")).toBeNull();
});

test("two addresses: the default one is first and says so", async () => {
  const site = { ...SHOP, id: "a2", label: null, contactName: "Site Demo", stateCode: "27", isDefault: false } as const;
  vi.mocked(api.getCustomer).mockResolvedValue({ ...RAVI, addresses: [SHOP, site] });
  show();
  await heading();
  const [first, second] = screen.getAllByRole("listitem");
  expect(first.textContent).toContain("ShopDefault");
  expect(first.textContent).toContain("27 Sample Street, Varachha");
  expect(first.textContent).toContain("Gujarat");
  expect(second.textContent).toContain("Site Demo");
  expect(second.textContent).toContain("Maharashtra");
  expect(second.textContent).not.toContain("Default");
});

test("orders lead to the order; another page keeps the profile, also when it fails", async () => {
  const user = userEvent.setup();
  vi.mocked(api.getCustomer).mockImplementation(async (_, page = 1) => ({
    ...RAVI,
    orderCount: 26,
    orders: { items: [order(page)], page, pageSize: 25, total: 26 },
  }));
  show();
  const link = await screen.findByRole("link", { name: /SV-000001/ });
  expect(link.getAttribute("href")).toBe("/crm/orders/view/?id=o1");
  const row = within(link.closest("tr")!);
  expect(row.getAllByRole("cell").at(-1)?.textContent).toBe("₹1,23,456.50");
  row.getByText("Dispatched");
  row.getByRole("cell", { name: "Unpaid" });

  vi.mocked(api.getCustomer).mockRejectedValueOnce(new Error("down"));
  await user.click(screen.getByRole("button", { name: "Page 2" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load the orders.");
  await heading();
  expect(new URLSearchParams(location.search).get("page")).toBe("2");
  expect(api.getCustomer).toHaveBeenLastCalledWith(RAVI.id, 2);

  await user.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("link", { name: /SV-000002/ });
  await user.click(screen.getByRole("button", { name: "Page 1" }));
  await screen.findByRole("link", { name: /SV-000001/ });
  expect(new URLSearchParams(location.search).get("page")).toBeNull();
});

test("a page of orders past the end leads back to page 1", async () => {
  vi.mocked(api.getCustomer).mockImplementation(async (_, page = 1) => ({
    ...RAVI,
    orderCount: 1,
    orders: { items: page === 1 ? [order(1)] : [], page, pageSize: 25, total: 1 },
  }));
  show(`/crm/customers/view/?id=${RAVI.id}&page=9`);
  await userEvent.click(await screen.findByRole("button", { name: "Go to page 1" }));
  await screen.findByRole("link", { name: /SV-000001/ });
});

test("without the right to see orders there is only their number", async () => {
  signIn(["customers.view"]);
  vi.mocked(api.getCustomer).mockResolvedValue({ ...RAVI, orderCount: 3, orders: undefined });
  show();
  await heading();
  screen.getByText("3 orders");
  screen.getByText("Your role can't open orders.");
  expect(screen.queryByRole("table")).toBeNull();
  expect(document.querySelector('a[href*="/crm/orders/view"]')).toBeNull();
});

test("an incomplete link and a customer that isn't there say different things", async () => {
  for (const address of ["/crm/customers/view/", "/crm/customers/view/?id=207"]) {
    show(address);
    await screen.findByText("This link doesn't lead to a customer.");
    cleanup();
  }
  expect(api.getCustomer).not.toHaveBeenCalled();

  vi.mocked(api.getCustomer).mockResolvedValue(null);
  show();
  await screen.findByText("This customer doesn't exist.");
  expect(screen.getByRole("link", { name: "All customers" }).getAttribute("href")).toBe("/crm/customers/");
});

test("a failed customer shows the reference and can be tried again", async () => {
  vi.mocked(api.getCustomer).mockRejectedValueOnce(new ApiError(500, { requestId: "req-7" }));
  show();
  expect((await screen.findByRole("alert")).textContent).toMatch(/Couldn't load this customer\..*req-7/);
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await heading();
});

test("nothing is asked for before the session is there, or without permission", async () => {
  vi.mocked(api.getMe).mockReturnValue(new Promise(() => {}));
  show();
  expect(api.getCustomer).not.toHaveBeenCalled();
  cleanup();

  signIn(DEFAULT_ROLES["Store / Inventory"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getCustomer).not.toHaveBeenCalled();
});

test("a refusal by the server takes away what was loaded before", async () => {
  const client = show();
  await heading();
  vi.mocked(api.getCustomer).mockRejectedValue(new ApiError(403, { code: "FORBIDDEN" }));
  await act(() => client.invalidateQueries({ queryKey: ["crm", "customer"] }));
  await screen.findByText(/don't have access/);
  expect(screen.queryByText(/Ravi|ravi/)).toBeNull();
  await waitFor(() => expect(document.title).toBe("Customer | Siddhi Vinayak CRM"));
});

test("another customer never shows the one before while loading", async () => {
  const client = show();
  await heading();
  vi.mocked(api.getCustomer).mockReturnValue(new Promise(() => {}));
  act(() => {
    history.pushState(null, "", `/crm/customers/view/?id=${PROFILE}`);
    client.setQueryData(["crm", "me"], (me: api.Me) => ({ ...me, name: "Other" })); // the mocked address needs a render
  });
  await waitFor(() => expect(screen.queryByText(/Ravi/)).toBeNull());
  screen.getByRole("heading", { level: 1, name: "Customer" });
});
