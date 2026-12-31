// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OrderView } from "@/app/crm/(app)/orders/view/order-view";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import sample from "@/lib/sample-data.json";
import type { PermissionKey } from "@/shared/permissions";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getOrder: vi.fn(),
  getCustomers: vi.fn(),
}));

const order = (sample as unknown as { orders: api.OrderDetail[] }).orders.find(({ status }) => status === "PLACED")!;

const show = (permissions: PermissionKey[] = ["orders.view", "orders.update_status"]) => {
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions,
    mustChangePassword: false,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NuqsAdapter>
      <QueryClientProvider client={client}>
        <OrderView />
      </QueryClientProvider>
    </NuqsAdapter>,
  );
};

beforeEach(() => history.replaceState(null, "", `/crm/orders/view/?id=${order.id}`));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test("Buyer details links to the customer's account when the clerk can view customers", async () => {
  const userId = "50000000-0000-4000-8000-000000000009";
  vi.mocked(api.getOrder).mockResolvedValue({ ...order, userId });
  show(["orders.view", "customers.view"]);
  const profile = await screen.findByRole("link", { name: "Customer profile" });
  expect(profile.getAttribute("href")).toBe(`/crm/customers/view/?id=${userId}`);
  cleanup();

  show(["orders.view"]);
  await screen.findByText("Buyer details");
  expect(screen.queryByRole("link", { name: "Customer profile" })).toBeNull();
});

test("a sample order opens its matching demo account only with customer access", async () => {
  const buyer = {
    id: "50000000-0000-4000-8000-000000000010",
    name: order.contactName,
    businessName: order.buyerType === "RETAILER" ? order.buyerName : null,
    mobile: order.mobile,
    email: "buyer.sample@example.com",
    type: order.buyerType,
    city: order.city,
    accountStatus: "ACTIVE" as const,
    retailerStatus: null,
    createdAt: order.createdAt,
    orderCount: 1,
  };
  vi.mocked(api.getOrder).mockResolvedValue({ ...order, isSample: true });
  vi.mocked(api.getCustomers).mockResolvedValue({
    items: [buyer],
    page: 1,
    pageSize: 25,
    total: 1,
    cities: [],
    maxOrderCount: 1,
  });
  show(["orders.view"]);
  await screen.findByText("Buyer details");
  expect(api.getCustomers).not.toHaveBeenCalled();
  cleanup();

  show(["orders.view", "customers.view"]);
  const profile = await screen.findByRole("link", { name: "Customer profile" });
  expect(api.getCustomers).toHaveBeenCalledWith({ q: order.mobile, type: order.buyerType });
  expect(profile.getAttribute("href")).toBe(`/crm/customers/view/?id=${buyer.id}`);
});

test("a real order doesn't pretend that its steps work; a sample order can still be tried", async () => {
  vi.mocked(api.getOrder).mockResolvedValue({ ...order, isSample: undefined });
  show();
  expect((await screen.findByRole("button", { name: /confirm/i })).getAttribute("aria-disabled")).toBe("true");
  cleanup();

  vi.mocked(api.getOrder).mockResolvedValue({ ...order, isSample: true });
  show();
  expect((await screen.findByRole("button", { name: /confirm/i })).getAttribute("aria-disabled")).not.toBe("true");
});

test("without the right to see orders nothing is asked, and a refusal shows the same page", async () => {
  show(["customers.view"]);
  await screen.findByText(/You don.t have access to this/);
  expect(api.getOrder).not.toHaveBeenCalled();
  cleanup();

  vi.mocked(api.getOrder).mockRejectedValue(new ApiError(403, { code: "FORBIDDEN" }));
  show();
  await screen.findByText(/You don.t have access to this/);
});
