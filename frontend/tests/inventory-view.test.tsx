// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rememberInventoryList } from "@/app/crm/(app)/inventory/last-list";
import { HistoryView } from "@/app/crm/(app)/inventory/view/history-view";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getMovements: vi.fn(),
  adjustStock: vi.fn(),
  getOrders: vi.fn(),
}));

const COIL: api.InventoryItem = {
  id: "11111111-1111-7111-8111-111111111111",
  sku: "TST-COIL-90",
  variantLabel: "90 m",
  productId: "p1",
  productName: "Test Cable",
  modelNumber: null,
  brandName: "Test Brand",
  categoryName: "Cables",
  unit: "COIL",
  gstRateBp: 1800,
  stockOnHand: 2,
  lowStockLevel: 3,
  status: "LOW",
};
const movement = (id: string, more: Partial<api.StockMovement>): api.StockMovement => ({
  id,
  createdAt: "2026-12-24T10:12:00.000Z",
  type: "ADJUSTMENT",
  quantityChange: -1,
  stockAfter: 2,
  reason: null,
  note: null,
  staffName: null,
  order: null,
  purchase: null,
  ...more,
});
const ROWS = [
  movement("m3", { reason: "DAMAGED", note: "Wet box", staffName: "Test Clerk" }),
  movement("m2", { type: "ORDER_PLACED", stockAfter: 3, order: { id: "o1", orderNumber: "SV-000001" } }),
  movement("m1", {
    type: "PURCHASE_RECEIVED",
    quantityChange: 4,
    stockAfter: 4,
    purchase: { id: "u1", purchaseNumber: "PUR-000001" },
  }),
];

const serve = (variant: api.InventoryItem = COIL, items = ROWS, total = items.length) =>
  vi
    .mocked(api.getMovements)
    .mockImplementation(async (_, { page = 1 }) => ({ items, page, pageSize: 25, total, variant }));

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });

const params = () => Object.fromEntries(new URLSearchParams(location.search));
const lastQuery = () => vi.mocked(api.getMovements).mock.lastCall?.[1];

function show(address = `/crm/inventory/view/?id=${COIL.id}`) {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <HistoryView />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
  return client;
}
const heading = () => screen.findByRole("heading", { level: 1, name: COIL.sku });
const value = (name: string) => screen.getByText(name, { selector: "dt" }).nextElementSibling?.textContent;

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}; // jsdom has none of these
  Element.prototype.hasPointerCapture = () => false;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  signIn(DEFAULT_ROLES["Store / Inventory"]);
  serve();
  vi.mocked(api.getOrders).mockResolvedValue({ items: [], page: 1, pageSize: 100, total: 0 });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

test("the balance, where it came from, and the way back", async () => {
  rememberInventoryList("stock=low&page=2");
  show();
  await heading();
  expect(document.title).toBe("TST-COIL-90 | Siddhi Vinayak CRM");
  expect(value("On hand")).toBe("2 coils");
  expect(value("Low-stock level")).toBe("3 coils");
  expect(screen.queryByText(/Latest cost/)).toBeNull(); // the API didn't send it
  const link = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
  expect(link("Inventory")).toBe("/crm/inventory/?stock=low&page=2");
  expect(link("Test Cable")).toBe("/crm/products/view/?id=p1");
  expect(link("SV-000001")).toBe("/crm/orders/view/?id=o1");
  expect(link("PUR-000001")).toBe("/crm/purchases/view/?id=u1");

  const [damaged, placed, received] = screen.getAllByRole("row").slice(1);
  expect(damaged.textContent).toMatch(/Adjustment.*Damaged.*-1.*24-12-2026 15:42.*2.*Wet box.*Test Clerk/);
  expect(placed.textContent).toContain("Buyer or system");
  within(received).getByRole("cell", { name: "+4" });
  rememberInventoryList("");
});

test("the latest cost shows when the API sends it", async () => {
  serve({ ...COIL, costPricePaise: 10_000 });
  show();
  await heading();
  expect(value("Latest cost, without GST")).toBe("₹100.00");
});

test("filters go into the address and to the API, and a failed one keeps the variant", async () => {
  const user = userEvent.setup();
  show(`/crm/inventory/view/?id=${COIL.id}&from=2026-12-01&to=0002-01-01&page=2`);
  await heading();
  expect(lastQuery()).toEqual({ type: null, from: "2026-12-01", to: null, page: 2 });

  vi.mocked(api.getMovements).mockRejectedValueOnce(new Error("down"));
  await user.click(screen.getByRole("button", { name: /Filters/ }));
  screen.getByRole("combobox", { name: "Type" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Purchase received" }));
  await waitFor(() =>
    expect(params()).toEqual({ id: COIL.id, type: "PURCHASE_RECEIVED", from: "2026-12-01", to: "0002-01-01" }),
  );
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load the history.");
  expect(value("On hand")).toBe("2 coils");

  serve(COIL, []);
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByText("No movements match these filters.");
  act(() => history.back());
  await waitFor(() => expect(params()).toMatchObject({ page: "2" }));
});

test("an adjustment shows the new balance, asks, and is sent once", async () => {
  const user = userEvent.setup();
  vi.mocked(api.adjustStock).mockResolvedValue({ variantId: COIL.id, stockAfter: 1 });
  show();
  await user.click(await screen.findByRole("button", { name: "Adjust stock" }));
  expect(value("On hand now")).toBe("2 coils");
  const change = screen.getByRole("textbox", { name: "Change" });
  await user.type(change, "-1");
  expect(value("After this change")).toBe("1 coil");
  screen.getByRole("combobox", { name: "Reason" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Damaged" }));
  await user.click(screen.getByRole("button", { name: "Save adjustment" }));

  const question = await screen.findByRole("dialog", { name: "Change the stock of TST-COIL-90?" });
  expect(question.textContent).toContain("from 2 coils to 1 coil (-1, Damaged)");
  expect(api.adjustStock).not.toHaveBeenCalled();
  serve({ ...COIL, stockOnHand: 1 });
  await user.click(within(question).getByRole("button", { name: "Change stock" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(vi.mocked(api.adjustStock).mock.calls).toEqual([
    [{ variantId: COIL.id, quantityChange: -1, reason: "DAMAGED", note: null }, expect.any(String)],
  ]);
  expect(value("On hand")).toBe("1 coil");
});

test("every mistake shows at its field, and Other needs a note", async () => {
  const user = userEvent.setup();
  show();
  await user.click(await screen.findByRole("button", { name: "Adjust stock" }));
  const change = screen.getByRole("textbox", { name: "Change" });
  const save = () => user.click(screen.getByRole("button", { name: "Save adjustment" }));
  await save();
  await screen.findByText("Fill in this field.");
  screen.getByText("Choose one from the list.");

  screen.getByRole("combobox", { name: "Reason" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Other" }));
  for (const [typed, message] of [
    ["0", "Enter a number other than 0."],
    ["1.5", "Enter a whole number."],
    ["-3", "Only 2 on hand."],
  ]) {
    await user.clear(change);
    await user.type(change, typed);
    await save();
    await screen.findByText(message);
    screen.getByText("Write what happened.");
    expect(value("After this change")).toBe("—");
  }
  expect(api.adjustStock).not.toHaveBeenCalled();
});

test("someone else was faster: the field says what is left, and a retry keeps its key", async () => {
  const user = userEvent.setup();
  vi.mocked(api.adjustStock)
    .mockRejectedValueOnce(new ApiError(0, {}))
    .mockRejectedValueOnce(
      new ApiError(409, {
        code: "OUT_OF_STOCK",
        message: "Only 1 on hand.",
        fields: { quantityChange: "Only 1 on hand." },
      }),
    );
  show();
  await user.click(await screen.findByRole("button", { name: "Adjust stock" }));
  await user.type(screen.getByRole("textbox", { name: "Change" }), "-2");
  screen.getByRole("combobox", { name: "Reason" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Sample" }));
  for (let tries = 0; tries < 2; tries++) {
    if (tries === 1) serve({ ...COIL, stockOnHand: 1 });
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));
    await user.click(await screen.findByRole("button", { name: "Change stock" }));
    await waitFor(() => expect(api.adjustStock).toHaveBeenCalledTimes(tries + 1));
  }
  expect(await screen.findAllByText("Only 1 on hand.")).toHaveLength(2);
  await waitFor(() => expect(value("On hand now")).toBe("1 coil"));
  const [first, second] = vi.mocked(api.adjustStock).mock.calls;
  expect(second[1]).toBe(first[1]);
});

test("a lost answer: the dialog says so and shows the latest stock, and the same change keeps its key", async () => {
  const user = userEvent.setup();
  const lost = new ApiError(0, { code: "NETWORK" });
  const refused = new ApiError(422, { code: "VALIDATION_FAILED" });
  vi.mocked(api.adjustStock).mockRejectedValueOnce(lost).mockRejectedValueOnce(refused).mockRejectedValueOnce(lost);
  show();
  await user.click(await screen.findByRole("button", { name: "Adjust stock" }));
  screen.getByRole("combobox", { name: "Reason" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Damaged" }));
  const change = screen.getByRole("textbox", { name: "Change" });
  for (const [tries, quantity] of ["-1", "2", "-1"].entries()) {
    await user.clear(change);
    await user.type(change, quantity);
    if (tries === 0) serve({ ...COIL, stockOnHand: 1 });
    await user.click(screen.getByRole("button", { name: "Save adjustment" }));
    await user.click(await screen.findByRole("button", { name: "Change stock" }));
    await waitFor(() => expect(api.adjustStock).toHaveBeenCalledTimes(tries + 1));
    if (tries === 0) {
      await screen.findByText(/didn't say whether this is saved/);
      await waitFor(() => expect(value("On hand now")).toBe("1 coil"));
    }
  }
  const keys = vi.mocked(api.adjustStock).mock.calls.map(([, key]) => key);
  expect(keys[2]).toBe(keys[0]);
  expect(keys[1]).not.toBe(keys[0]);
});

test("only who may adjust gets the button", async () => {
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  show();
  await heading();
  expect(screen.queryByRole("button", { name: "Adjust stock" })).toBeNull();
});

test("an incomplete link, an unknown item and a refusal say different things", async () => {
  show("/crm/inventory/view/?id=207");
  await screen.findByText("This link doesn't lead to an item.");
  expect(api.getMovements).not.toHaveBeenCalled();
  cleanup();

  vi.mocked(api.getMovements).mockResolvedValue(null);
  show();
  await screen.findByText("This item doesn't exist.");
  cleanup();

  serve();
  const client = show();
  await heading();
  vi.mocked(api.getMovements).mockRejectedValue(new ApiError(403, { code: "FORBIDDEN" }));
  await act(() => client.invalidateQueries({ queryKey: ["crm", "movements"] }));
  await screen.findByText(/don't have access/);
  expect(screen.queryByText(/TST-COIL-90/)).toBeNull();
});
