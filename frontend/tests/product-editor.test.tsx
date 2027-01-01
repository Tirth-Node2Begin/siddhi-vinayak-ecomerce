// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ProductPage } from "@/app/crm/(app)/products/editor/product-page";
import { MoneyInput } from "@/components/ui/money-input";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { formatMoney } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import type { PermissionKey } from "@/shared/permissions";
import { CATEGORIES, PRODUCT_ID, savedProduct } from "./product-example";

// a real form with many fields, so slower than the other tests
vi.setConfig({ testTimeout: 20_000 });

vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getProduct: vi.fn(),
  getCategories: vi.fn(),
  getGstRates: vi.fn(),
  createProduct: vi.fn(),
  updateProduct: vi.fn(),
  createVariant: vi.fn(),
  updateVariant: vi.fn(),
  updateVariantPrices: vi.fn(),
  saveProductImages: vi.fn(),
  saveProductSpecs: vi.fn(),
  setProductState: vi.fn(),
  uploadFile: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/components/crm/crm-search", () => ({ CrmSearch: () => null }));
const said = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast: said, dismissSuccessToasts: () => {} }));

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
URL.createObjectURL = () => "blob:photo";
URL.revokeObjectURL = () => {};

const EDITOR: PermissionKey[] = ["catalog.view", "catalog.edit"];
const MANAGER: PermissionKey[] = [...EDITOR, "prices.edit"];

let client: QueryClient;
let product: api.ProductDetail;

beforeEach(() => {
  vi.resetAllMocks();
  product = savedProduct();
  vi.mocked(api.getProduct).mockImplementation(async () => structuredClone(product));
  vi.mocked(api.getCategories).mockResolvedValue(CATEGORIES);
  vi.mocked(api.getGstRates).mockResolvedValue([0, 500, 1800, 4000]);
});
afterEach(cleanup);

async function open(permissions: PermissionKey[], address = `/crm/products/view/?id=${PRODUCT_ID}`) {
  window.history.replaceState(null, "", address);
  vi.mocked(api.getMe).mockResolvedValue({ id: "s1", name: "Kiran", permissions } as never);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  render(
    <QueryClientProvider client={client}>
      <ProductPage create={address.includes("/new/")} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(document.querySelector("[aria-busy]")).toBeNull());
  return userEvent.setup();
}

const field = (name: string, index = 0) => screen.getAllByLabelText<HTMLInputElement>(name)[index];
const save = () => screen.getByRole("button", { name: /^Save/ });
const photo = (name: string) => new File(["x"], name, { type: "image/png" });
const chooseFiles = (label: string, files: File[]) =>
  fireEvent.change(document.querySelector(`input[type=file][aria-label="${label}"]`)!, { target: { files } });
const photoOrder = () => [...document.querySelectorAll("ol img")].map((image) => image.getAttribute("src"));

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  field(label).focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name: option }));
}

type MoneyProps = { rate?: number; inclusive?: boolean; onPaise: (paise: number | null) => void };

function Money({ rate = 1800, inclusive = true, onPaise }: MoneyProps) {
  const [value, setValue] = useState<number | null>(null);
  return (
    <MoneyInput
      aria-label="Price"
      value={value}
      onChange={(paise) => {
        setValue(paise);
        onPaise(paise);
      }}
      inclusive={inclusive}
      gstRateBp={rate}
      preview="Customer pays"
    />
  );
}

test("price incl. GST: stored without it, and a new rate leaves the paise alone", async () => {
  const user = userEvent.setup();
  const onPaise = vi.fn();
  const { rerender, container } = render(<Money onPaise={onPaise} />);
  await user.type(field("Price"), "1180.00");
  expect(onPaise).toHaveBeenLastCalledWith(100000);
  expect(container.textContent).toContain(`Customer pays ${formatMoney(118000)} incl. 18% GST`);
  expect(field("Price").value).toBe("1180.00");

  onPaise.mockClear();
  rerender(<Money onPaise={onPaise} rate={500} />);
  expect(container.textContent).toContain(`Customer pays ${formatMoney(105000)} incl. 5% GST`);
  expect(field("Price").value).toBe("1050.00");
  rerender(<Money onPaise={onPaise} rate={500} inclusive={false} />);
  expect(field("Price").value).toBe("1000.00");
  expect(onPaise).not.toHaveBeenCalled();
});

test("a price that no whole paise give says what is really paid", async () => {
  const user = userEvent.setup();
  const onPaise = vi.fn();
  const { container } = render(<Money onPaise={onPaise} />);
  await user.type(field("Price"), "999.03");
  expect(onPaise).toHaveBeenLastCalledWith(84664);
  expect(container.textContent).toContain(`${formatMoney(99903)} can't be reached`);
  expect(container.textContent).toContain(`Customer pays ${formatMoney(99904)}`);
  await user.clear(field("Price"));
  expect(onPaise).toHaveBeenLastCalledWith(null);
  await user.type(field("Price"), "x");
  expect(onPaise).toHaveBeenLastCalledWith(NaN);
  expect(field("Price").value).toBe("x");
});

test("missing, malformed and unknown products, a denied visit, and a failed load with retry", async () => {
  await open(MANAGER, "/crm/products/view/");
  expect(screen.getByText("This product doesn't exist.")).toBeTruthy();
  cleanup();
  await open(MANAGER, "/crm/products/view/?id=1");
  expect(screen.getByText("This product doesn't exist.")).toBeTruthy();
  expect(api.getProduct).not.toHaveBeenCalled();
  cleanup();
  vi.mocked(api.getProduct).mockResolvedValueOnce(null);
  await open(MANAGER);
  expect(screen.getByText("This product doesn't exist.")).toBeTruthy();
  cleanup();
  await open(["orders.view"]);
  expect(screen.getByText(/You don't have access/)).toBeTruthy();
  cleanup();
  await open(["catalog.view"], "/crm/products/new/");
  expect(screen.getByText(/You don't have access/)).toBeTruthy();
  cleanup();
  vi.mocked(api.getProduct).mockRejectedValueOnce(new ApiError(500, { requestId: "req_1" }));
  const user = await open(MANAGER);
  expect(screen.getByText("req_1")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Test LED Street Light" })).toBeTruthy();
});

test("someone who only looks gets text without fields, and costs only with the key", async () => {
  await open(["catalog.view"]);
  expect(document.querySelectorAll("input, form, fieldset")).toHaveLength(0);
  expect(screen.getByText("TSL-100-40")).toBeTruthy();
  expect(screen.queryByText(/Cost price/)).toBeNull();
  cleanup();
  product.variants[0].costPricePaise = 70000;
  await open(["catalog.view", "cost_price.view"]);
  expect(screen.getAllByText(/Cost price/)).toHaveLength(1);
});

const LIST = /What the website needs/;
const headings = () => screen.getAllByRole("heading", { level: 2 }).map(({ textContent }) => textContent);
const SECTIONS = ["Basic info", "Variants", "Specifications", "Visibility", "Photos", "Tax"];

test("the sections have the same order for everyone, and a draft always says what is missing", async () => {
  product.images = [];
  product.variants[1] = { ...product.variants[1], customerPricePaise: null };
  await open(MANAGER);
  expect(headings()).toEqual(SECTIONS);
  cleanup();

  await open(["catalog.view"]);
  expect(headings()).toEqual(SECTIONS);
  expect(screen.getByText("2 of 4 ready")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /missing, go there/ })).toBeNull();
  cleanup();

  // only what this person can add leads somewhere
  const user = await open(["catalog.view", "prices.edit"]);
  expect(headings()).toEqual(SECTIONS);
  expect(screen.queryByRole("button", { name: /At least one photo/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: /Both selling prices for TSL-100-40/ }));
  expect(document.activeElement).toBe(field("Customer price", 1));
  await user.keyboard("1500");
  expect(screen.getByText("3 of 4 ready")).toBeTruthy();
  cleanup();

  await open(MANAGER, "/crm/products/new/");
  expect(headings()).toEqual(SECTIONS);
  expect(screen.getByText("0 of 2 ready")).toBeTruthy();
  cleanup();

  product = savedProduct({ state: "archived" });
  await open(MANAGER);
  expect(headings()).toEqual(SECTIONS);
  expect(screen.queryByText(LIST)).toBeNull();
});

test("the line under the title fits what someone may do", async () => {
  await open(["catalog.view"]);
  expect(screen.getByText("Not on the website yet. Nothing is missing.")).toBeTruthy();
  expect(screen.getByText("Piece")).toBeTruthy();
  cleanup();
  await open(MANAGER);
  expect(screen.getByText(/Nothing is missing: turn on/)).toBeTruthy();
  cleanup();

  product = savedProduct({ state: "published" });
  await open(["catalog.view"]);
  expect(screen.getByText("On the website. Buyers can see it.")).toBeTruthy();
  cleanup();
  await open(["catalog.view", "prices.edit"]);
  expect(screen.getByText(/What you save is visible to buyers/)).toBeTruthy();
  cleanup();

  product = savedProduct({ state: "archived" });
  await open(["catalog.view"]);
  expect(screen.getByText("Not on the website and not in the product list.")).toBeTruthy();
});

test("each option and specification is a numbered group, so its Name and Value can be told apart", async () => {
  await open(MANAGER);
  const value = (group: HTMLElement) => within(group).getByLabelText<HTMLInputElement>("Value").value;
  expect(value(screen.getByRole("group", { name: "Specification 1" }))).toBe("IP65");
  const variant = within(screen.getByRole("listitem", { name: "100 W · 4000 K" }));
  expect(value(variant.getByRole("group", { name: "Option 2" }))).toBe("4000 K");
});

test("a photo of no variant in particular says so", async () => {
  await open(MANAGER);
  expect(screen.getByRole("combobox", { name: "Shows" }).textContent).toBe("Every variant");
});

test("without prices.edit prices are read-only; with only prices.edit nothing else is a field", async () => {
  await open(EDITOR);
  expect(field("Customer price").readOnly).toBe(true);
  expect(field("Name").readOnly).toBe(false);
  expect(screen.queryByText("Enter incl. GST")).toBeNull();
  cleanup();

  const user = await open(["catalog.view", "prices.edit"]);
  expect(screen.queryByLabelText("Name")).toBeNull();
  expect(screen.queryByRole("button", { name: "Add variant" })).toBeNull();
  await user.clear(field("Customer price"));
  await user.type(field("Customer price"), "1100");
  vi.mocked(api.updateVariantPrices).mockResolvedValue({ id: "v", version: 3 });
  await user.click(save());
  await waitFor(() => expect(said.success).toHaveBeenCalled());
  expect(vi.mocked(api.updateVariantPrices).mock.calls).toEqual([
    [
      savedProduct().variants[0].id,
      { version: 2, mrpPaise: 130000, customerPricePaise: 110000, retailerPricePaise: 90000 },
    ],
  ]);
  expect(api.updateProduct).not.toHaveBeenCalled();
});

test("a new draft: the address follows the name, a refused variant doesn't create it again, then the list opens", async () => {
  const user = await open(MANAGER, "/crm/products/new/");
  await user.click(screen.getByRole("button", { name: "Add variant" }));
  await user.type(field("Name"), "Test LED Light");
  expect(field("Address on the website").value).toBe("test-led-light");
  await user.click(save());
  await waitFor(() => expect(document.activeElement).toBe(field("Category"))); // the first one that is wrong
  expect(api.createProduct).not.toHaveBeenCalled();

  await choose(user, "Category", "Lighting");
  await choose(user, "Subcategory", "Street lights");
  await user.type(field("SKU"), "tsl-1");
  await user.type(field("Label"), "70 W");
  await user.type(field("HSN code"), "940542");
  await choose(user, "GST rate", "18%");

  vi.mocked(api.createProduct).mockResolvedValue({ id: PRODUCT_ID, version: 1 });
  vi.mocked(api.createVariant).mockRejectedValueOnce(
    new ApiError(409, { code: "CONFLICT", fields: { sku: "This SKU is already used." }, requestId: "req_2" }),
  );
  product = savedProduct({ version: 1, name: "Test LED Light", variants: [] });
  await user.click(save());
  expect(await screen.findByText("This SKU is already used.")).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(field("SKU")));
  expect(screen.getByText("Already saved: the product details.")).toBeTruthy();
  expect(screen.getByText("req_2")).toBeTruthy();
  expect(said.success).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  expect(location.pathname + location.search).toBe(`/crm/products/view/?id=${PRODUCT_ID}`);
  expect(vi.mocked(api.createProduct).mock.calls[0][0]).toMatchObject({
    slug: "test-led-light",
    categoryId: CATEGORIES[0].children[0].id,
    gstRateBp: 1800,
  });

  await user.clear(field("SKU"));
  await user.type(field("SKU"), "tsl-2");
  vi.mocked(api.createVariant).mockResolvedValue({ id: "v9", version: 1 });
  await user.click(save());
  await waitFor(() => expect(said.success).toHaveBeenCalledWith("Test LED Light saved."));
  expect(api.createProduct).toHaveBeenCalledTimes(1);
  expect(api.updateProduct).not.toHaveBeenCalled();
  expect(vi.mocked(api.createVariant).mock.calls[1][1]).toMatchObject({ sku: "TSL-2", label: "70 W" });
  await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull());
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/crm/products/");
});

test("a version conflict keeps what was typed; Reload asks, then shows the latest", async () => {
  const user = await open(MANAGER);
  await user.type(field("Name"), " 2");
  vi.mocked(api.updateProduct).mockRejectedValue(
    new ApiError(409, { code: "VERSION_CONFLICT", updatedBy: "Priya", updatedAt: "2026-12-24T10:12:00.000Z" }),
  );
  await user.click(save());
  const card = await screen.findByText(/changed by Priya at 24 Dec 2026, 3:42/);
  expect(field("Name").value).toBe("Test LED Street Light 2");
  await waitFor(() => expect(document.activeElement).toBe(card.parentElement));

  product = savedProduct({ version: 5, name: "Priya's name" });
  await user.click(screen.getByRole("button", { name: "Reload" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reload" }));
  await waitFor(() => expect(field("Name").value).toBe("Priya's name"));
  expect(screen.queryByText(/changed by Priya at/)).toBeNull();
});

test("logged out and offline: the input stays and the words say what to do", async () => {
  const user = await open(MANAGER);
  await user.type(field("Name"), " 2");
  vi.mocked(api.updateProduct).mockRejectedValueOnce(new ApiError(401, { code: "UNAUTHENTICATED" }));
  await user.click(save());
  expect(await screen.findByText(/log in again in another tab/)).toBeTruthy();
  vi.mocked(api.updateProduct).mockRejectedValueOnce(new ApiError(0, { code: "NETWORK" }));
  await user.click(save());
  expect(await screen.findByText(/No connection to the server/)).toBeTruthy();
  expect(field("Name").value).toBe("Test LED Street Light 2");
  expect(save()).toBeTruthy();
});

test("newer data from the server never replaces unsaved input, only a clean form", async () => {
  const user = await open(MANAGER);
  await user.type(field("Name"), " 2");
  product = savedProduct({ version: 5, name: "Other name" });
  await act(() => client.refetchQueries({ queryKey: qk.crm.product(PRODUCT_ID) }));
  expect(field("Name").value).toBe("Test LED Street Light 2");
  await user.click(screen.getByRole("button", { name: "Discard" }));
  await waitFor(() => expect(field("Name").value).toBe("Other name"));
  expect(screen.queryByText("Unsaved changes")).toBeNull();
});

test("the checklist follows the form, leads to what is missing, and publishing saves first", async () => {
  product.variants[1] = { ...product.variants[1], customerPricePaise: null, retailerPricePaise: null };
  const user = await open(MANAGER);
  const toggle = screen.getByRole("switch", { name: "Show on website" });
  await user.click(toggle);
  const problem = (await screen.findByText(/Something is missing before/)).parentElement!;
  await waitFor(() => expect(document.activeElement).toBe(problem));
  const first = screen.getByRole("heading", { name: "Basic info" });
  expect(problem.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  for (const name of ["Show what is missing", "see Visibility"]) {
    await user.click(screen.getByRole("button", { name }));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Visibility" }));
  }
  expect(screen.getByText("3 of 4 ready")).toBeTruthy();
  expect(api.setProductState).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: /Both selling prices for TSL-100-40/ }));
  expect(document.activeElement).toBe(field("Customer price", 1));
  await user.keyboard("1500");
  await user.type(field("Retailer price", 1), "1350");
  expect(screen.queryByRole("button", { name: /Both selling prices/ })).toBeNull();

  vi.mocked(api.updateVariantPrices).mockResolvedValue({ id: "v", version: 3 });
  vi.mocked(api.setProductState).mockImplementation(async (id) => {
    product = savedProduct({ version: 5, state: "published" });
    return { id, version: 5 };
  });
  await user.click(toggle);
  await waitFor(() => expect(said.success).toHaveBeenCalledWith("Test LED Street Light is on the website now."));
  expect(vi.mocked(api.updateVariantPrices).mock.calls[0][1]).toMatchObject({ customerPricePaise: 150000 });
  expect(api.setProductState).toHaveBeenCalledWith(PRODUCT_ID, "publish", 4);
  expect(toggle.getAttribute("aria-checked")).toBe("true");
});

test("on the website: switching off a variant asks, an incomplete save is stopped and offers a way out", async () => {
  product = savedProduct({ state: "published" });
  product.variants.pop();
  const user = await open(MANAGER);
  const active = screen.getByRole("switch", { name: "Active" });
  await user.click(active);
  expect(active.getAttribute("aria-checked")).toBe("true");
  await user.click(screen.getByRole("button", { name: "Switch off" }));
  expect(active.getAttribute("aria-checked")).toBe("false");
  await user.click(save());
  expect(await screen.findByText(/can't be left incomplete/)).toBeTruthy();
  expect(api.updateVariant).not.toHaveBeenCalled();

  vi.mocked(api.setProductState).mockImplementation(async (id) => {
    product = { ...product, version: 5, state: "draft" };
    return { id, version: 5 };
  });
  await user.click(screen.getByRole("button", { name: "Take off the website" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Take off the website" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // what was changed but not saved is still there
  expect(active.getAttribute("aria-checked")).toBe("false");
  vi.mocked(api.updateVariant).mockResolvedValue({ id: "v", version: 3 });
  await user.click(save());
  await waitFor(() => expect(api.updateVariant).toHaveBeenCalledTimes(1));
});

test("archived: only text and Restore, which gives a draft", async () => {
  product = savedProduct({ state: "archived" });
  const user = await open(MANAGER);
  expect(document.querySelector("form")).toBeNull();
  vi.mocked(api.setProductState).mockImplementation(async (id) => {
    product = savedProduct({ version: 5 });
    return { id, version: 5 };
  });
  await user.click(screen.getByRole("button", { name: "Restore as draft" }));
  expect(api.setProductState).toHaveBeenCalledWith(PRODUCT_ID, "restore", 4);
  expect(await screen.findAllByLabelText("SKU")).toHaveLength(2);
});

test("photos and variants are reordered with the keyboard", async () => {
  product.images = ["a", "b", "c"].map((id) => ({ uploadId: id, url: `/media/${id}.webp`, alt: id, variantId: null }));
  const user = await open(MANAGER);
  screen.getByRole("button", { name: "Move photo 3 up" }).focus();
  await user.keyboard("{Enter}");
  expect(photoOrder()).toEqual(["/media/a-320.webp", "/media/c-320.webp", "/media/b-320.webp"]);
  expect(screen.getByText("Photo 3 is now photo 2 of 3.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Move photo 2 up" }));
  expect(screen.getByText("Photo 2 is now photo 1 of 3. It is the main photo.")).toBeTruthy();
  expect(field("Description of the photo").value).toBe("c");

  await user.click(screen.getByRole("button", { name: "Move variant 2 up" }));
  expect([field("SKU", 0).value, field("SKU", 1).value]).toEqual(["TSL-100-40", "TSL-70-57"]);
  expect(field("Value").value).toBe("100 W"); // the options moved along

  vi.mocked(api.updateVariant).mockResolvedValue({ id: "v", version: 3 });
  vi.mocked(api.saveProductImages).mockResolvedValue({ id: PRODUCT_ID, version: 5 });
  await user.click(save());
  await waitFor(() => expect(api.saveProductImages).toHaveBeenCalled());
  expect(vi.mocked(api.saveProductImages).mock.calls[0][1].images.map(({ uploadId }) => uploadId)).toEqual([
    "c",
    "a",
    "b",
  ]);
  expect(vi.mocked(api.updateVariant).mock.calls.map(([id, { sortOrder }]) => [id, sortOrder])).toEqual([
    [savedProduct().variants[1].id, 0],
    [savedProduct().variants[0].id, 1],
  ]);
});

test("a new variant takes over the option names, and can be removed until it is saved", async () => {
  const user = await open(MANAGER);
  expect(screen.queryByRole("button", { name: "Remove variant 2" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Add variant" }));
  const row = within(screen.getByRole("listitem", { name: "Variant 3" }));
  expect(row.getAllByLabelText<HTMLInputElement>("Name").map(({ value }) => value)).toEqual([
    "Wattage",
    "Colour temperature",
  ]);
  await user.click(screen.getByRole("button", { name: "Remove variant 3" }));
  expect(screen.queryByRole("listitem", { name: "Variant 3" })).toBeNull();
  await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull());
});

test("uploads: wrong files stay here, a failed one is sent again, saving waits", async () => {
  const user = await open(MANAGER);
  chooseFiles("Add photos", [new File(["x"], "plan.pdf", { type: "application/pdf" })]);
  expect(await screen.findByText("This is not a JPG, PNG or WebP photo.")).toBeTruthy();
  expect(api.uploadFile).not.toHaveBeenCalled();

  vi.mocked(api.uploadFile).mockRejectedValueOnce(new ApiError(0, { message: "No connection.", requestId: "req_3" }));
  chooseFiles("Add photos", [photo("front.png")]);
  expect(await screen.findByText("No connection.")).toBeTruthy();

  let finish: (result: { uploadId: string; url: string }) => void = () => {};
  vi.mocked(api.uploadFile).mockImplementationOnce((_file, _purpose, onProgress) => {
    onProgress?.(0.4);
    return new Promise((resolve) => (finish = resolve));
  });
  await user.click(screen.getByRole("button", { name: "Upload front.png again" }));
  expect((await screen.findByRole("progressbar")).getAttribute("aria-valuenow")).toBe("40");
  await user.click(save());
  expect(await screen.findByText(/still being uploaded/)).toBeTruthy();
  expect(api.saveProductImages).not.toHaveBeenCalled();

  await act(async () => finish({ uploadId: "u2", url: "/media/u2.webp" }));
  await waitFor(() => expect(photoOrder()).toEqual(["/media/products/u1-320.webp", "/media/u2-320.webp"]));
  vi.mocked(api.saveProductImages).mockResolvedValue({ id: PRODUCT_ID, version: 5 });
  await user.click(save());
  await waitFor(() => expect(said.success).toHaveBeenCalled());
});

test("leaving with unsaved changes asks; after saving it doesn't", async () => {
  const user = await open(MANAGER);
  await user.type(field("Name"), " 2");
  await user.click(screen.getByRole("link", { name: "Products" }));
  await user.click(await screen.findByRole("button", { name: "Stay here" }));

  vi.mocked(api.updateProduct).mockResolvedValue({ id: PRODUCT_ID, version: 5 });
  product = savedProduct({ version: 5, name: "Test LED Street Light 2" });
  await user.click(save());
  await waitFor(() => expect(said.success).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull());
  expect(router.replace).not.toHaveBeenCalled(); // only after adding one
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(false);
});

test("a photo can be dragged to the front", async () => {
  product.images = ["a", "b"].map((id) => ({ uploadId: id, url: `/media/${id}.webp`, alt: id, variantId: null }));
  await open(MANAGER);
  const dataTransfer = { types: ["text/uri-list"], effectAllowed: "" };
  fireEvent.dragStart(screen.getByRole("link", { name: "Open photo 2 in a new tab" }), { dataTransfer });
  const first = screen.getByRole("link", { name: "Open photo 1 in a new tab" });
  fireEvent.dragOver(first, { dataTransfer });
  fireEvent.drop(first, { dataTransfer });
  expect(photoOrder()).toEqual(["/media/b-320.webp", "/media/a-320.webp"]);
});

test("a datasheet is uploaded, replaced and removed", async () => {
  const user = await open(MANAGER);
  const pdf = (name: string) => new File(["x"], name, { type: "application/pdf" });
  vi.mocked(api.uploadFile).mockResolvedValueOnce({ uploadId: "d1", url: "/media/d1.pdf" });
  chooseFiles("Add datasheet", [pdf("first.pdf")]);
  expect((await screen.findByRole("link", { name: /first.pdf/ })).getAttribute("href")).toBe("/media/d1.pdf");
  vi.mocked(api.uploadFile).mockResolvedValueOnce({ uploadId: "d2", url: "/media/d2.pdf" });
  chooseFiles("Replace datasheet", [pdf("second.pdf")]);
  await screen.findByRole("link", { name: /second.pdf/ });

  vi.mocked(api.updateProduct).mockResolvedValue({ id: PRODUCT_ID, version: 5 });
  await user.click(save());
  await waitFor(() =>
    expect(api.updateProduct).toHaveBeenCalledWith(PRODUCT_ID, { version: 4, datasheetUploadId: "d2" }),
  );
  await waitFor(() => expect(said.success).toHaveBeenCalled());

  // one that is removed on its way is stopped
  vi.mocked(api.uploadFile).mockReturnValueOnce(new Promise(() => {}));
  chooseFiles("Add datasheet", [pdf("third.pdf")]);
  await user.click(await screen.findByRole("button", { name: "Remove third.pdf" }));
  expect(screen.queryByText("third.pdf")).toBeNull();
  expect(vi.mocked(api.uploadFile).mock.lastCall?.[3]?.aborted).toBe(true);
});

test("after a save, categories count their products again", async () => {
  const user = await open(MANAGER);
  vi.mocked(api.updateProduct).mockResolvedValue({ id: PRODUCT_ID, version: 99 });
  await user.type(field("Name"), " X");
  await user.click(save());
  await waitFor(() => expect(api.getCategories).toHaveBeenCalledTimes(2));
});
