// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { OrderView } from "@/app/crm/(app)/orders/view/order-view";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import type { PermissionKey } from "@/shared/permissions";
import { ORDER as order } from "./order-example";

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
  moveOrder: vi.fn(),
  cancelOrder: vi.fn(),
}));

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

test("the order moves with the status that was on the screen, and needs the right to", async () => {
  vi.mocked(api.getOrder).mockResolvedValue(order);
  show(["orders.view"]);
  const off = await screen.findByRole("button", { name: "Confirm order" });
  expect(off.getAttribute("aria-disabled")).toBe("true");
  expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
  cleanup();

  vi.mocked(api.moveOrder).mockResolvedValue({});
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Confirm order" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Confirm order" }));
  await waitFor(() =>
    expect(api.moveOrder).toHaveBeenCalledWith(order.id, expect.objectContaining({ from: "PLACED", to: "CONFIRMED" })),
  );
});

test("what the server finds wrong with a step shows in the dialog, which stays open", async () => {
  vi.mocked(api.getOrder).mockResolvedValue(order);
  vi.mocked(api.moveOrder).mockRejectedValue(
    new ApiError(422, { code: "VALIDATION_FAILED", fields: { note: "Too long." } }),
  );
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Confirm order" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Confirm order" }));
  await dialog.findByText("Too long.");
});

test("an order is cancelled only with a reason, and not once it has left", async () => {
  vi.mocked(api.getOrder).mockResolvedValue(order);
  vi.mocked(api.cancelOrder).mockResolvedValue({});
  show(["orders.view", "orders.cancel"]);
  fireEvent.click(await screen.findByRole("button", { name: "Cancel order" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Cancel order" }));
  await waitFor(() => expect(dialog.getByLabelText("Reason").getAttribute("aria-invalid")).toBe("true"));
  expect(api.cancelOrder).not.toHaveBeenCalled();
  fireEvent.change(dialog.getByLabelText("Reason"), { target: { value: "Not available" } });
  fireEvent.click(dialog.getByRole("button", { name: "Cancel order" }));
  await waitFor(() =>
    expect(api.cancelOrder).toHaveBeenCalledWith(order.id, { from: "PLACED", reason: "Not available" }),
  );
  cleanup();

  vi.mocked(api.getOrder).mockResolvedValue({ ...order, status: "DISPATCHED" });
  show(["orders.view", "orders.cancel"]);
  await screen.findByText("Buyer details");
  expect(screen.queryByRole("button", { name: "Cancel order" })).toBeNull();
});

test("staff see what the buyer wrote next to an item", async () => {
  vi.mocked(api.getOrder).mockResolvedValue(order);
  show();
  expect(await screen.findAllByText(/In three pieces of 50 m/)).not.toHaveLength(0);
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
