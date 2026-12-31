// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CategoriesList } from "@/app/crm/(app)/categories/categories-list";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";
import { category } from "./product-example";

vi.mock("next/link", () => ({
  default: ({ onClick, ...props }: ComponentProps<"a">) => (
    <a
      {...props}
      onClick={(event) => {
        event.preventDefault(); // jsdom can't navigate
        onClick?.(event);
      }}
    />
  ),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
  getOrders: vi.fn(),
  getVendors: vi.fn(),
}));

const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const [LIGHTING, STREET, OUTDOOR, OLD, FLOOD] = [1, 2, 3, 4, 5].map(id);

const street = (change: Partial<api.Subcategory> = {}): api.Subcategory => ({
  ...category(STREET, "Street lights", LIGHTING),
  productCount: 2,
  archivedCount: 1,
  sortOrder: 7,
  ...change,
});
const tree = (child = street()): api.Category[] => [
  {
    ...category(LIGHTING, "Lighting"),
    productCount: child.productCount,
    archivedCount: child.archivedCount,
    children: [child],
  },
  { ...category(OUTDOOR, "Outdoor lighting"), children: [] },
  { ...category(OLD, "Old stock"), isActive: false, children: [category(FLOOD, "Flood lamps", OLD)] },
];
const EMPTY = { productCount: 0, archivedCount: 0 };

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });
const serve = (categories: api.Category[]) => vi.mocked(api.getCategories).mockResolvedValue(categories);
const params = () => Object.fromEntries(new URLSearchParams(location.search));

function show(address = "/crm/categories/") {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <CategoriesList />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const textbox = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
/** The names in the list, without the address below each */
const names = () =>
  within(screen.getByRole("table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) => row.querySelector("td .font-mono")?.previousElementSibling?.textContent);

/** With the keyboard, as someone without a mouse does it */
async function choose(name: string, action: string, parentName?: string) {
  const user = userEvent.setup();
  if (parentName) {
    const parent = await screen.findByRole("button", { name: `Subcategories of ${parentName}` });
    if (parent.getAttribute("aria-expanded") === "false") await user.click(parent);
  }
  (await screen.findByRole("button", { name: `Actions for ${name}` })).focus();
  await user.keyboard("{Enter}");
  const item = await screen.findByRole("menuitem", { name: action });
  while (document.activeElement !== item) await user.keyboard("{ArrowDown}");
  await user.keyboard("{Enter}");
  return user;
}

async function chooseParent(user: ReturnType<typeof userEvent.setup>, name: string) {
  screen.getByRole("combobox", { name: "Parent category" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name }));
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
  vi.spyOn(toast, "success").mockReturnValue(undefined as never);
  vi.spyOn(toast, "error").mockReturnValue(undefined as never);
  signIn(DEFAULT_ROLES["Store / Inventory"]);
  serve(tree());
  vi.mocked(api.createCategory).mockResolvedValue({ id: id(9), updatedAt: "2026-12-29T07:00:00.000Z" });
  vi.mocked(api.updateCategory).mockResolvedValue({ id: STREET, updatedAt: "2026-12-29T07:00:00.000Z" });
  vi.mocked(api.deleteCategory).mockResolvedValue({ id: STREET });
  vi.mocked(api.getOrders).mockResolvedValue({ items: [], page: 1, pageSize: 100, total: 0 });
  vi.mocked(api.getVendors).mockResolvedValue({ items: [], page: 1, pageSize: 25, total: 0 });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

test("parents start closed and can be expanded independently with the keyboard and mouse", async () => {
  show();
  const toggle = await screen.findByRole("button", { name: "Subcategories of Lighting" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(names()).toEqual(["Lighting", "Outdoor lighting", "Old stock"]);
  toggle.focus();
  await userEvent.keyboard("{Enter}");
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(screen.queryByText("Flood lamps")).toBeNull();
  await userEvent.click(button("Subcategories of Old stock"));
  const link = await screen.findByRole("link", { name: "2 products in Street lights" });
  expect(link.getAttribute("href")).toBe(`/crm/products/?category=${STREET}`);
  expect(screen.getByRole("link", { name: /1 archived in Street lights/ }).getAttribute("href")).toBe(
    `/crm/products/?category=${STREET}&state=archived`,
  );
  expect(names()).toEqual([
    "Lighting",
    "Lighting › Street lights",
    "Outdoor lighting",
    "Old stock",
    "Old stock › Flood lamps",
  ]);
  expect(screen.getByRole("row", { name: /Flood lamps/ }).textContent).toContain("InactiveParent inactive");

  toggle.focus();
  await userEvent.keyboard("{Enter}");
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(names()).not.toContain("Lighting › Street lights");
});

test("the address holds search and filters, Back undoes a change, and nonsense is left out", async () => {
  const user = userEvent.setup();
  show("/crm/categories/?q=street&level=nonsense&parent=nonsense&page=0");
  await screen.findByText("Shown for its subcategories");
  expect(names()).toEqual(["Lighting", "Lighting › Street lights"]);
  expect(screen.getByRole("heading", { level: 1 }).nextElementSibling?.textContent).toBe("1");

  await user.click(button(/^Filters/));
  screen.getByRole("combobox", { name: "Status" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Inactive" }));
  await waitFor(() => expect(params()).toMatchObject({ q: "street", status: "inactive" }));
  expect(await screen.findByText("No categories match this search or filter.")).toBeTruthy();
  act(() => history.back());
  await waitFor(() => expect(params()).not.toHaveProperty("status"));
  await waitFor(() => expect(names()).toHaveLength(2));
});

test("25 families to a page, and a page past the end leads back", async () => {
  serve(
    Array.from({ length: 26 }, (_, index) => ({
      ...category(id(index + 100), `Test ${index + 1}`),
      children: [category(id(index + 200), `Part ${index + 1}`, id(index + 100))],
    })),
  );
  show("/crm/categories/?page=2");
  await screen.findByText("Test 26");
  expect(names()).toEqual(["Test 26"]);
  await userEvent.click(button("Subcategories of Test 26"));
  expect(names()).toEqual(["Test 26", "Test 26 › Part 26"]);
  expect(screen.getByText("26–26 of 26")).toBeTruthy();
  cleanup();
  show("/crm/categories/?page=9");
  await userEvent.click(await screen.findByRole("button", { name: "Go to page 1" }));
  await waitFor(() => expect(names()).toHaveLength(25));
});

test("a subcategory is added below the row it was started from", async () => {
  show();
  const user = await choose("Lighting", "Add subcategory");
  await user.type(textbox("Name"), "Garden lights");
  expect(screen.getByText("It will be: Lighting › Garden lights.")).toBeTruthy();
  await user.click(button("Add subcategory"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(vi.mocked(api.createCategory).mock.calls).toEqual([
    [
      {
        name: "Garden lights",
        slug: "garden-lights",
        parentId: LIGHTING,
        description: null,
        imageUploadId: null,
        sortOrder: 0,
      },
      expect.any(String),
    ],
  ]);
  expect(api.getCategories).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(document.activeElement).toBe(button("Actions for Lighting")));
});

test("a move shows the new path and sends only the parent", async () => {
  show();
  const user = await choose("Street lights", "Edit", "Lighting");
  await chooseParent(user, "Outdoor lighting");
  expect(screen.getByText("It will be: Outdoor lighting › Street lights. Its 3 products move with it.")).toBeTruthy();
  await user.click(button("Save changes"));
  await waitFor(() => expect(api.updateCategory).toHaveBeenCalledOnce());
  expect(vi.mocked(api.updateCategory).mock.lastCall).toEqual([
    STREET,
    { parentId: OUTDOOR, updatedAt: street().updatedAt },
  ]);
});

test("to the top level, and nothing is sent when nothing changed", async () => {
  show();
  let user = await choose("Street lights", "Edit", "Lighting");
  await user.click(button("Save changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateCategory).not.toHaveBeenCalled();

  user = await choose("Street lights", "Edit", "Lighting");
  await chooseParent(user, "Top level");
  expect(screen.getByText(/It will be: Street lights, at the top level/)).toBeTruthy();
  await user.click(button("Save changes"));
  await waitFor(() => expect(vi.mocked(api.updateCategory).mock.lastCall?.[1]).toMatchObject({ parentId: null }));
});

test("parents: active ones and the saved one, never itself, and locked with subcategories", async () => {
  show();
  let user = await choose("Outdoor lighting", "Edit");
  screen.getByRole("combobox", { name: "Parent category" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Top level", "Lighting"]);
  cleanup();

  show();
  user = await choose("Flood lamps", "Edit", "Old stock");
  expect(screen.getByRole("combobox", { name: "Parent category" }).textContent).toBe("Old stock (inactive)");
  cleanup();

  show();
  user = await choose("Lighting", "Edit");
  expect(screen.getByRole<HTMLButtonElement>("combobox", { name: "Parent category" }).disabled).toBe(true);
  expect(screen.getByText(/has subcategories, so it has to stay at the top level/)).toBeTruthy();
});

test("a field that the server refuses is marked and the input stays", async () => {
  const taken = "Another category already uses this address.";
  vi.mocked(api.createCategory).mockRejectedValue(
    new ApiError(409, { code: "CONFLICT", message: "Check the marked fields.", fields: { slug: taken } }),
  );
  const user = userEvent.setup();
  show();
  await screen.findByRole("table");
  await waitFor(() => expect(button("Add category").getAttribute("aria-disabled")).toBe("false"));
  await user.click(button("Add category"));
  await user.type(textbox("Name"), "Lighting");
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add category" }));
  expect(await screen.findByText(taken)).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(textbox("Address on the website")));
  expect(textbox("Name").value).toBe("Lighting");
});

test("after someone else's change the form opens again with the latest version", async () => {
  vi.mocked(api.updateCategory).mockRejectedValueOnce(
    new ApiError(409, { code: "VERSION_CONFLICT", message: "This category was changed by someone else." }),
  );
  show();
  const user = await choose("Street lights", "Edit", "Lighting");
  await user.type(textbox("Name"), " X");
  await user.click(button("Save changes"));
  serve(tree(street({ name: "Road lights", updatedAt: "2026-12-29T08:00:00.000Z" })));
  await user.click(await screen.findByRole("button", { name: "Load the latest version" }));
  await waitFor(() => expect(textbox("Name").value).toBe("Road lights"));
});

test("a category in use is explained with links instead of deleted", async () => {
  show();
  const user = await choose("Street lights", "Delete", "Lighting");
  let dialog = screen.getByRole("dialog", { name: "Street lights can't be deleted yet" });
  expect(within(dialog).queryByRole("button", { name: "Delete category" })).toBeNull();
  expect(within(dialog).getByRole("link", { name: "Show 2 products" }).getAttribute("href")).toBe(
    `/crm/products/?category=${STREET}`,
  );
  expect(within(dialog).getByRole("link", { name: "Show 1 archived product" })).toBeTruthy();
  await user.keyboard("{Escape}");

  await choose("Lighting", "Delete");
  dialog = screen.getByRole("dialog");
  // its products are all in the subcategory
  expect(within(dialog).getAllByRole("link")).toHaveLength(1);
  expect(within(dialog).getByRole("link", { name: "Show 1 subcategory" }).getAttribute("href")).toBe(
    `/crm/categories/?parent=${LIGHTING}`,
  );
});

test("an empty one is deleted once, and the focus goes to the title", async () => {
  serve(tree(street(EMPTY)));
  show();
  const user = await choose("Street lights", "Delete", "Lighting");
  expect(screen.getByRole("dialog", { name: "Delete Street lights?" })).toBeTruthy();
  serve([{ ...category(LIGHTING, "Lighting"), children: [] }]);
  await user.dblClick(button("Delete category"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(vi.mocked(api.deleteCategory).mock.calls).toEqual([[STREET]]);
  expect(toast.success).toHaveBeenCalledWith("Street lights deleted.");
  expect(names()).toEqual(["Lighting"]);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })));
});

test("the server's refusal shows its own counts; offline can be tried again; already gone is fine", async () => {
  serve(tree(street(EMPTY)));
  vi.mocked(api.deleteCategory)
    .mockRejectedValueOnce(new ApiError(0, { code: "NETWORK", message: "No connection to the server." }))
    .mockRejectedValueOnce(
      new ApiError(409, { code: "CONFLICT", blocking: { products: 0, archivedProducts: 4, children: 0 } }),
    )
    .mockRejectedValueOnce(new ApiError(404, { code: "NOT_FOUND" }));
  show();
  const user = await choose("Street lights", "Delete", "Lighting");
  await user.click(button("Delete category"));
  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No connection to the server.", undefined));
  await user.click(button("Delete category"));
  const link = await screen.findByRole("link", { name: "Show 4 archived products" });
  expect(link.getAttribute("href")).toBe(`/crm/products/?category=${STREET}&state=archived`);
  await user.keyboard("{Escape}");

  await choose("Street lights", "Delete", "Lighting");
  await user.click(button("Delete category"));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Street lights was already deleted."));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("who may only look gets the list without actions; without the right, nothing is asked for", async () => {
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  show();
  await userEvent.click(await screen.findByRole("button", { name: "Subcategories of Lighting" }));
  await screen.findByRole("link", { name: "2 products in Street lights" });
  expect(screen.queryByRole("button", { name: /Actions for|Add category/ })).toBeNull();
  cleanup();

  vi.mocked(api.getCategories).mockClear();
  signIn(["dashboard.view"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getCategories).not.toHaveBeenCalled();
});

test("nothing yet offers the first one, and a failed list can be tried again", async () => {
  vi.mocked(api.getCategories).mockRejectedValueOnce(new Error("down"));
  serve([]);
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load the categories.");
  await userEvent.click(button("Try again"));
  await screen.findByText("No categories yet.");
  expect(screen.getAllByRole("button", { name: "Add category" })).toHaveLength(1);
});

test("a parent that is deleted while the form is open is not mistaken for the top level", async () => {
  const gone = "This category no longer exists. Choose another one.";
  vi.mocked(api.createCategory).mockRejectedValue(
    new ApiError(422, {
      code: "VALIDATION_FAILED",
      message: "Please fix the highlighted fields.",
      fields: { parentId: gone },
    }),
  );
  show();
  const user = await choose("Outdoor lighting", "Add subcategory");
  await user.type(textbox("Name"), "Lamps");
  serve(tree().filter(({ id }) => id !== OUTDOOR));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add subcategory" }));
  expect(await screen.findByText(gone)).toBeTruthy();
  expect(await screen.findByText("The chosen category no longer exists. Choose another one.")).toBeTruthy();
  expect(textbox("Name").value).toBe("Lamps");
});
