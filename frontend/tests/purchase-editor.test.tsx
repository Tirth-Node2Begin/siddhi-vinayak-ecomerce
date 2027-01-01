// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { totalsOf } from "@/app/crm/(app)/purchases/editor/form";
import { PurchasePage } from "@/app/crm/(app)/purchases/editor/purchase-page";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import type { PermissionKey } from "@/shared/permissions";
import type { PurchaseLine } from "@/shared/schemas/purchase";

// a real form with many fields, so slower than the other tests
vi.setConfig({ testTimeout: 20_000 });

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/components/crm/crm-search", () => ({ CrmSearch: () => null }));
const said = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast: said, dismissSuccessToasts: () => {} }));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getPurchase: vi.fn(),
  createPurchase: vi.fn(),
  updatePurchase: vi.fn(),
  receivePurchase: vi.fn(),
  cancelPurchase: vi.fn(),
  getInventory: vi.fn(),
  getVendors: vi.fn(),
  createVendor: vi.fn(),
  uploadFile: vi.fn(),
}));

// jsdom has none of these
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.scrollIntoView = () => {};
window.scrollBy = () => {};
Element.prototype.hasPointerCapture = () => false;
URL.createObjectURL = () => "blob:bill";
URL.revokeObjectURL = () => {};

const ID = "44444444-4444-7444-8444-444444444444";
const CLERK: PermissionKey[] = ["catalog.view", "purchases.view", "purchases.manage"];
const VENDOR = { id: "11111111-1111-7111-8111-111111111111", name: "Test Cables", gstin: null, isActive: true };

const item = (sku: string, gstRateBp = 1800): api.InventoryItem => ({
  id: `variant-${sku}`,
  sku,
  variantLabel: "90 m",
  productId: `product-${sku}`,
  productName: `Wire ${sku}`,
  modelNumber: null,
  categoryName: "Wires",
  unit: "COIL",
  gstRateBp,
  stockOnHand: 2,
  lowStockLevel: 3,
  status: "LOW",
});
const ITEMS = [item("W-15"), item("W-25", 500)];

const draftOf = (fields: api.PurchaseFields, version: number): api.PurchaseDetail => {
  const items = fields.items.map(({ variantId, quantity, costPricePaise }) => {
    const { id, ...known } = ITEMS.find((one) => one.id === variantId)!;
    const taxablePaise = quantity * costPricePaise;
    const taxPaise = Math.floor((taxablePaise * known.gstRateBp) / 10000 + 0.5);
    const { sku, variantLabel, productId, productName, unit, gstRateBp } = known;
    const sums = { taxablePaise, taxPaise, totalPaise: taxablePaise + taxPaise };
    return {
      variantId: id,
      ...{ sku, variantLabel, productId, productName, unit, quantity, costPricePaise, gstRateBp },
      ...sums,
    };
  });
  const sum = (key: "taxablePaise" | "taxPaise" | "totalPaise") => items.reduce((all, line) => all + line[key], 0);
  return {
    id: ID,
    version,
    purchaseNumber: "PUR-000045",
    status: "DRAFT",
    vendor: { ...VENDOR, id: fields.vendorId },
    vendorInvoiceNumber: fields.vendorInvoiceNumber,
    vendorInvoiceDate: fields.vendorInvoiceDate,
    items,
    subtotalPaise: sum("taxablePaise"),
    taxPaise: sum("taxPaise"),
    totalPaise: sum("totalPaise"),
    invoice: fields.invoiceUploadId
      ? { uploadId: fields.invoiceUploadId, name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 9 }
      : null,
    notes: fields.notes,
    ...{ createdAt: "2026-12-26T05:00:00.000Z", createdBy: "Asha", updatedAt: "2026-12-26T05:00:00.000Z" },
    ...{ receivedAt: null, receivedBy: null, cancelledAt: null, cancelledBy: null },
  };
};
const FIELDS: api.PurchaseFields = {
  vendorId: VENDOR.id,
  vendorInvoiceNumber: "TC/7",
  vendorInvoiceDate: "2026-12-01",
  items: [{ variantId: "variant-W-15", quantity: 5, costPricePaise: 10000 }],
  invoiceUploadId: null,
  notes: null,
};

/** What the server has */
let purchase: api.PurchaseDetail | null;
const answer = () => {
  const { id, version, purchaseNumber, status } = purchase!;
  return { id, version, purchaseNumber, status };
};

beforeEach(() => {
  vi.resetAllMocks();
  purchase = draftOf(FIELDS, 1);
  vi.mocked(api.getPurchase).mockImplementation(async () => structuredClone(purchase));
  vi.mocked(api.createPurchase).mockImplementation(async (fields) => {
    purchase = draftOf(fields, 1);
    return answer();
  });
  vi.mocked(api.updatePurchase).mockImplementation(async (_, { version, ...fields }) => {
    if (version !== purchase!.version) throw new ApiError(409, { code: "VERSION_CONFLICT" });
    purchase = draftOf(fields, version + 1);
    return answer();
  });
  vi.mocked(api.receivePurchase).mockImplementation(async (_, version) => {
    purchase = { ...purchase!, status: "RECEIVED", version: version + 1, receivedAt: "2026-12-27T05:00:00.000Z" };
    purchase.receivedBy = "Ravi";
    return answer();
  });
  vi.mocked(api.cancelPurchase).mockImplementation(async (_, version) => {
    purchase = { ...purchase!, status: "CANCELLED", version: version + 1, cancelledAt: "2026-12-27T05:00:00.000Z" };
    return answer();
  });
  vi.mocked(api.getInventory).mockImplementation(async ({ q = "" }) => {
    const items = ITEMS.filter(({ sku }) => sku.includes(q));
    return { items, page: 1, pageSize: 10, total: items.length, counts: { low: 2, out: 0 } };
  });
  vi.mocked(api.getVendors).mockResolvedValue({
    items: [{ ...VENDOR } as api.Vendor],
    ...{ page: 1, pageSize: 10, total: 1 },
  });
});
afterEach(cleanup);

async function open(permissions = CLERK, address = `/crm/purchases/view/?id=${ID}`) {
  window.history.replaceState(null, "", address);
  vi.mocked(api.getMe).mockResolvedValue({ id: "s1", name: "Kiran", permissions } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PurchasePage create={address.includes("/new/")} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(document.querySelector("[aria-busy]")).toBeNull());
  return userEvent.setup();
}
type User = ReturnType<typeof userEvent.setup>;

const NEW = "/crm/purchases/new/";
const field = (name: string | RegExp, index = 0) => screen.getAllByLabelText<HTMLInputElement>(name)[index];
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const line = (index: number) => screen.getByRole("listitem", { name: new RegExp(`^Line ${index}:`) });
const alerts = () => screen.queryAllByRole("alert").map(({ textContent }) => textContent);

async function choose(user: User, label: string, option: RegExp) {
  await user.click(field(label));
  await user.click(await screen.findByRole("option", { name: option }));
}
async function fillIn(user: User) {
  await choose(user, "Vendor", /Test Cables/);
  await user.type(field("Invoice number"), "TC/7");
  fireEvent.change(field("Invoice date"), { target: { value: "2026-12-01" } });
  await choose(user, "Add a SKU", /W-15/);
  await user.keyboard("5");
  await user.type(field(/^Cost for one/), "100");
}

test("the sums are in whole paise, half a paisa rounded up on each line", () => {
  const of = (quantity: string, costPricePaise: number | null, gstRateBp: number) =>
    ({ quantity, costPricePaise, gstRateBp }) as PurchaseLine;
  expect(totalsOf([of("5", 10000, 1800)])).toEqual({
    ...{ subtotalPaise: 50000, taxPaise: 9000, totalPaise: 59000, incomplete: 0 },
  });
  // 4.5, 0.5 and 5.94, as in PurchaseTest.php
  expect(totalsOf([of("1", 25, 1800), of("1", 10, 500), of("3", 11, 1800)])).toMatchObject({ taxPaise: 12 });
  expect(totalsOf([of("", 25, 1800), of("1", NaN, 500), of("1.5", 1, 0), of("1", null, 0)])).toMatchObject({
    ...{ totalPaise: 0, incomplete: 4 },
  });
});

test("adding one: the focus goes to the quantity, Enter sends nothing, and the saved draft leads to the list", async () => {
  const user = await open(CLERK, NEW);
  await fillIn(user);
  expect(line(1).textContent).toContain("Line total ₹590.00");
  expect(field(/^Quantity in coils/).value).toBe("5");

  await user.type(field(/^Quantity in coils/), "{Enter}");
  await user.type(field(/^Cost for one/), "{Enter}");
  expect(api.createPurchase).not.toHaveBeenCalled();

  await user.click(button("Save draft"));
  await waitFor(() => expect(said.success).toHaveBeenCalledWith("PUR-000045 saved as a draft."));
  expect(vi.mocked(api.createPurchase).mock.calls[0][0]).toEqual(FIELDS);
  expect(location.pathname + location.search).toBe(`/crm/purchases/view/?id=${ID}`);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("PUR-000045");
  expect(screen.queryByText("Unsaved changes")).toBeNull();
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/crm/purchases/");
  expect(api.receivePurchase).not.toHaveBeenCalled();
});

test("a SKU that is already there leads to its line", async () => {
  const user = await open();
  await choose(user, "Add a SKU", /W-25/);
  expect(document.activeElement).toBe(field(/^Quantity in coils/, 1));
  await user.keyboard("2");
  await choose(user, "Add a SKU", /W-15/);
  expect(screen.getAllByRole("listitem", { name: /^Line/ })).toHaveLength(2);
  expect(document.activeElement).toBe(field(/^Quantity in coils/, 0));
  expect(screen.getByText("W-15 is already on line 1. Change its quantity there.")).toBeTruthy();
  expect(screen.getByText(/One line isn't complete yet/)).toBeTruthy();

  await user.click(button("Remove line 1, W-15"));
  expect(line(1).textContent).toContain("W-25");
  expect(field(/^Quantity in coils/).value).toBe("2");
});

test("what is missing or wrong is said at its field, and nothing is sent", async () => {
  const user = await open(CLERK, NEW);
  await user.click(button("Receive stock"));
  await waitFor(() => expect(alerts()).toContain("Choose a vendor."));
  expect(alerts()).toContain("Add at least one SKU.");
  await fillIn(user);
  fireEvent.change(field("Invoice date"), { target: { value: "2099-01-01" } });
  await user.clear(field(/^Quantity in coils/));
  await user.type(field(/^Quantity in coils/), "1.5");
  await user.clear(field(/^Cost for one/));
  await user.click(button("Save draft"));
  await waitFor(() => expect(alerts()).toContain("Fill in this field."));
  expect(alerts()).toEqual(expect.arrayContaining(["This date is in the future.", "Enter a whole number."]));
  expect(api.createPurchase).not.toHaveBeenCalled();
});

test("the server's answers stand at the right line and field, and what was typed stays", async () => {
  vi.mocked(api.updatePurchase).mockRejectedValueOnce(
    new ApiError(422, {
      code: "VALIDATION_FAILED",
      fields: {
        "items.1.variantId": "This SKU is discontinued. Remove it or choose another one.",
        "items.0.quantity": "This is more than one purchase can hold.",
        vendorId: "This vendor is inactive. Choose an active one.",
        invoiceUploadId: "This file is no longer available. Upload it again.",
      },
    }),
  );
  const user = await open();
  await choose(user, "Add a SKU", /W-25/);
  await user.keyboard("2");
  await user.type(field(/^Cost for one/, 1), "3");
  await user.click(button("Save draft"));
  await screen.findByText("This vendor is inactive. Choose an active one.");
  expect(within(line(1)).getByRole("alert").textContent).toBe("This is more than one purchase can hold.");
  expect(within(line(2)).getByRole("alert").textContent).toMatch(/discontinued/);
  expect(screen.getByText(/no longer available/)).toBeTruthy();
  expect(field(/^Quantity in coils/, 1).value).toBe("2");
  await user.click(button("Save draft"));
  await waitFor(() => expect(said.success).toHaveBeenCalled());
});

test("receiving saves first, names the exact quantities, and leaves a record that can't be changed", async () => {
  const user = await open();
  await user.clear(field(/^Quantity in coils/));
  await user.type(field(/^Quantity in coils/), "7");
  await user.click(button("Receive stock"));
  const dialog = await screen.findByRole("dialog", { name: "Receive PUR-000045?" });
  expect(vi.mocked(api.updatePurchase).mock.calls[0][1]).toMatchObject({ version: 1, items: [{ quantity: 7 }] });
  expect(dialog.textContent).toContain("+7 coils");
  expect(dialog.textContent).toContain("₹826.00");
  expect(api.receivePurchase).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "Receive stock" }));
  await screen.findByText(/^It is in the stock/);
  expect(vi.mocked(api.receivePurchase).mock.calls).toEqual([[ID, 2, expect.any(String)]]);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.querySelectorAll("input, form")).toHaveLength(0);
  expect(screen.getByText(/by Ravi/)).toBeTruthy();
  expect(router.replace).not.toHaveBeenCalled(); // only after adding one
});

test("saved but not received: it says so, and trying again uses the same key", async () => {
  const user = await open(CLERK, NEW);
  await fillIn(user);
  const refuse = new ApiError(409, { code: "CONFLICT", message: "W-15: this is more than the stock can hold." });
  vi.mocked(api.receivePurchase).mockRejectedValueOnce(refuse).mockRejectedValueOnce(new ApiError(500));
  const confirm = async () =>
    user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Receive stock" }));
  await user.click(button("Receive stock"));
  await confirm();
  await screen.findByText(/PUR-000045 is saved as a draft, but not received\. W-15: this is more/);
  expect(location.search).toBe(`?id=${ID}`);
  await user.click(button("Try to receive it again"));
  await confirm();
  await screen.findByText(/didn't say whether it is received/);
  expect(router.replace).not.toHaveBeenCalled();
  await user.click(button("Receive stock"));
  await confirm();
  await waitFor(() => expect(said.success).toHaveBeenCalledWith("PUR-000045 received. The stock is updated."));
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/crm/purchases/");
  const keys = vi.mocked(api.receivePurchase).mock.calls.map(([, version, key]) => `${version} ${key}`);
  expect(keys).toHaveLength(3);
  expect(new Set(keys).size).toBe(1);
  expect(api.createPurchase).toHaveBeenCalledTimes(1);
});

test("someone else was faster: the latest version can be loaded", async () => {
  const user = await open();
  await user.type(field("Notes"), "Mine");
  purchase = { ...draftOf({ ...FIELDS, notes: "Theirs" }, 2) };
  await user.click(button("Save draft"));
  await screen.findByText(/Someone else changed this purchase.*Loading the latest version replaces it/);
  expect(field("Notes").value).toBe("Mine");
  await user.click(button("Load the latest version"));
  await waitFor(() => expect(field("Notes").value).toBe("Theirs"));
  expect(screen.queryByText(/Someone else/)).toBeNull();
});

test("an edit whose answer got lost is no conflict with itself", async () => {
  const user = await open();
  const arrives = vi.mocked(api.updatePurchase).getMockImplementation()!;
  vi.mocked(api.updatePurchase).mockImplementationOnce(async (id, change) => {
    await arrives(id, change);
    throw new ApiError(0, { code: "NETWORK" });
  });
  await user.type(field("Notes"), "One");
  await user.click(button("Save draft"));
  await screen.findByText(/No connection to the server/);
  await user.type(field("Notes"), " two");
  await user.click(button("Save draft"));
  await waitFor(() => expect(said.success).toHaveBeenCalled());
  expect(purchase).toMatchObject({ version: 3, notes: "One two" });
});

test("a new draft whose answer got lost is not added twice, whatever is changed before saving again", async () => {
  const user = await open(CLERK, NEW);
  await fillIn(user);
  const arrives = vi.mocked(api.createPurchase).getMockImplementation()!;
  vi.mocked(api.createPurchase).mockImplementationOnce(async (fields, key) => {
    await arrives(fields, key);
    throw new ApiError(0, { code: "NETWORK" });
  });
  await user.click(button("Save draft"));
  await screen.findByText(/No connection to the server/);
  await user.type(field("Invoice number"), "8");
  await user.click(button("Save draft"));
  await waitFor(() => expect(said.success).toHaveBeenCalled());
  const [first, second, ...more] = vi.mocked(api.createPurchase).mock.calls;
  expect(second).toEqual(first); // the same content with the same key, so the server answers with the same draft
  expect(more).toHaveLength(0);
  expect(purchase).toMatchObject({ version: 2, vendorInvoiceNumber: "TC/78" });
  expect(location.search).toBe(`?id=${ID}`);
});

test("a receipt that is still running is not called refused, and waits for a file that is on its way", async () => {
  vi.mocked(api.receivePurchase).mockRejectedValueOnce(new ApiError(409, { code: "REQUEST_IN_PROGRESS" }));
  vi.mocked(api.uploadFile).mockImplementationOnce(() => new Promise(() => {}));
  const user = await open();
  await user.click(button("Receive stock"));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Receive stock" }));
  await screen.findByText(/didn't say whether it is received/);
  expect(button("Try to receive it again")).toBeTruthy();
  const bill = new File(["x"], "bill.pdf", { type: "application/pdf" });
  fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [bill] } });
  await waitFor(() => expect(screen.queryByRole("button", { name: "Try to receive it again" })).toBeNull());
});

test("cancelling asks first", async () => {
  const user = await open();
  await user.click(button("Cancel draft"));
  const dialog = await screen.findByRole("dialog", { name: "Cancel PUR-000045?" });
  expect(api.cancelPurchase).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "Cancel draft" }));
  await screen.findByText("It never changed the stock.");
  expect(api.cancelPurchase).toHaveBeenCalledWith(ID, 1);
  expect(document.querySelector("form")).toBeNull();
});

test("a vendor added on the way is chosen, and the form stays as it was", async () => {
  vi.mocked(api.createVendor).mockResolvedValue({ id: "v2", updatedAt: "2026-12-26T05:00:00.000Z" });
  const user = await open(CLERK, NEW);
  await fillIn(user);
  await user.click(field("Vendor"));
  await user.click(await screen.findByRole("option", { name: "Add new vendor" }));
  const dialog = await screen.findByRole("dialog");
  await user.type(within(dialog).getAllByRole("textbox")[0], "New Wires");
  await user.click(within(dialog).getByRole("button", { name: "Add vendor" }));
  await waitFor(() => expect(field("Vendor").value).toBe("New Wires"));
  expect(api.createPurchase).not.toHaveBeenCalled(); // sending the vendor doesn't send the form around it
  await user.click(button("Save draft"));
  await waitFor(() => expect(api.createPurchase).toHaveBeenCalled());
  expect(vi.mocked(api.createPurchase).mock.calls[0][0]).toEqual({ ...FIELDS, vendorId: "v2" });
});

test("a file that is on its way or failed holds up the saving", async () => {
  const bill = new File(["x"], "bill.pdf", { type: "application/pdf" });
  const add = () => fireEvent.change(document.querySelector("input[type=file]")!, { target: { files: [bill] } });
  let fail: (error: ApiError) => void = () => {};
  vi.mocked(api.uploadFile).mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
  vi.mocked(api.uploadFile).mockResolvedValueOnce({ uploadId: "u1", url: "/api/v1/crm/files/u1" });
  const user = await open();
  add();
  await user.click(await screen.findByRole("button", { name: "Save draft" }));
  await screen.findByText(/still being uploaded/);
  await waitFor(() => expect(api.uploadFile).toHaveBeenCalled());
  fail(new ApiError(0, { code: "NETWORK" }));
  const again = await screen.findByRole("button", { name: "Upload bill.pdf again" });
  await user.click(button("Receive stock"));
  await screen.findByText(/isn't uploaded/);
  expect(api.updatePurchase).not.toHaveBeenCalled();

  await user.click(again);
  const download = await screen.findByRole("link", { name: "Download" });
  expect(download.getAttribute("href")).toBe("/api/v1/crm/files/u1?download=1");
  await user.click(button("Save draft"));
  await waitFor(() => expect(purchase!.invoice?.uploadId).toBe("u1"));
  expect(vi.mocked(api.uploadFile).mock.lastCall?.[1]).toBe("PURCHASE_INVOICE");
});

test("whoever can't change it gets text, links only to what they may open, and no page to add one", async () => {
  purchase = { ...draftOf({ ...FIELDS, invoiceUploadId: "u9", notes: "Left at the gate" }, 1) };
  await open(["purchases.view"]);
  expect(document.querySelectorAll("input, form")).toHaveLength(0);
  expect(screen.queryByRole("button", { name: /Receive|Cancel/ })).toBeNull();
  for (const text of ["Wire W-15", "5 coils", "TC/7", "Left at the gate"]) {
    expect(document.body.textContent).toContain(text);
  }
  expect(screen.getByRole("link", { name: /bill\.pdf/ }).getAttribute("href")).toBe("/api/v1/crm/files/u9");
  expect(screen.queryByRole("link", { name: /Wire W-15/ })).toBeNull();
  cleanup();
  await open(["purchases.view", "catalog.view"]);
  expect(screen.getByRole("link", { name: /Wire W-15/ }).getAttribute("href")).toBe(
    "/crm/inventory/view/?id=variant-W-15",
  );
  cleanup();
  await open(["purchases.view"], NEW);
  expect(screen.getByText(/You don't have access/)).toBeTruthy();
  cleanup();

  vi.mocked(api.getPurchase).mockClear();
  await open(["catalog.view"]);
  expect(screen.getByText(/You don't have access/)).toBeTruthy();
  cleanup();
  await open(CLERK, "/crm/purchases/view/?id=1");
  expect(screen.getByText("This address isn't complete.")).toBeTruthy();
  expect(api.getPurchase).not.toHaveBeenCalled();
  cleanup();
  purchase = null;
  await open();
  expect(screen.getByText("This purchase doesn't exist.")).toBeTruthy();
});

test("without the right to see the catalogue no SKU can be searched, and the page says so", async () => {
  await open(["purchases.view", "purchases.manage"]);
  expect(screen.getByText(/You can't search for SKUs/)).toBeTruthy();
  expect(api.getInventory).not.toHaveBeenCalled();
});
