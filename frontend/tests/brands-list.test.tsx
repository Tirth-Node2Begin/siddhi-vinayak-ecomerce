// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { BrandsList, initialsOf, matchingBrands } from "@/app/crm/(app)/brands/brands-list";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";
import { brand } from "./product-example";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast, dismissSuccessToasts: vi.fn() }));
vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getBrands: vi.fn(),
  createBrand: vi.fn(),
  updateBrand: vi.fn(),
}));

const PHILIPS: api.Brand = {
  ...brand("b1", "Philips"),
  logo: { uploadId: "u1", url: "/media/brands/u1.png" },
  productCount: 1200,
  archivedCount: 3,
};
const TEST_LAMPS: api.Brand = { ...brand("b2", "Test Lamps India"), isActive: false };
const ALL = [PHILIPS, TEST_LAMPS];
const NEWER = "2026-12-29T07:00:00.000Z";

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });
const serve = (brands: api.Brand[]) => vi.mocked(api.getBrands).mockResolvedValue(brands);
const params = () => Object.fromEntries(new URLSearchParams(location.search));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);
const conflict = () =>
  new ApiError(409, { code: "VERSION_CONFLICT", message: "This brand was changed by someone else.", updatedAt: NEWER });

function show(address = "/crm/brands/") {
  history.replaceState(null, "", address);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>
        <BrandsList />
      </NuqsAdapter>
    </QueryClientProvider>,
  );
}

/** Opens the "⋯" of a brand and chooses something in it, with the keyboard only. */
async function choose(user: ReturnType<typeof userEvent.setup>, name: string, action: string) {
  (await screen.findByRole("button", { name: `Actions for ${name}` })).focus();
  await user.keyboard("{Enter}");
  (await screen.findByRole("menuitem", { name: action })).focus();
  await user.keyboard("{Enter}");
  return screen.findByRole("dialog");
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
  vi.resetAllMocks();
  signIn(DEFAULT_ROLES["Store / Inventory"]);
  serve(ALL);
  vi.mocked(api.createBrand).mockResolvedValue({ id: "b3", updatedAt: NEWER });
  vi.mocked(api.updateBrand).mockResolvedValue({ id: "b1", updatedAt: NEWER });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("search, status and order", () => {
  const find = (q: string, status: "active" | "inactive" | null = null, sort: "name:asc" | "name:desc" = "name:asc") =>
    matchingBrands([{ ...TEST_LAMPS, slug: "tli-lights" }, PHILIPS, brand("b4", "abb")], { q, status, sort }).map(
      ({ name }) => name,
    );
  expect(find("")).toEqual(["abb", "Philips", "Test Lamps India"]);
  expect(find("", null, "name:desc")).toEqual(["Test Lamps India", "Philips", "abb"]);
  expect(find("  INDIA tli ")).toEqual(["Test Lamps India"]);
  expect(find("india philips")).toEqual([]);
  expect(find("", "inactive")).toEqual(["Test Lamps India"]);
  expect(find("i", "active")).toEqual(["Philips"]);
});

test("initials", () => {
  expect(["Test Lamps India", "philips"].map(initialsOf)).toEqual(["TL", "P"]);
});

test("a row shows the brand and leads to its products", async () => {
  const { container } = show();
  await screen.findByRole("table", { name: "Brands" });
  await waitFor(() => expect(names()).toEqual(["Philips", "TLTest Lamps India"]));
  expect(container.querySelector("img")?.getAttribute("src")).toBe("/media/brands/u1.png");
  const [, philips, lamps] = screen.getAllByRole("row");
  expect(within(philips).getByRole("cell", { name: "Active" })).toBeTruthy();
  expect(within(philips).getByRole("cell", { name: "philips" })).toBeTruthy();
  const links = within(philips).getAllByRole("link");
  expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["1,200 products", "/crm/products/?brand=b1"],
    ["+ 3 archived", "/crm/products/?brand=b1&state=archived"],
  ]);
  expect(within(lamps).getByRole("cell", { name: "Inactive" })).toBeTruthy();
  expect(within(lamps).getByText("0 products")).toBeTruthy();
  expect(within(lamps).queryByRole("link")).toBeNull();
});

test("the filter, the sorting and the page are in the address, and Back undoes them", async () => {
  const user = userEvent.setup();
  serve(Array.from({ length: 30 }, (_, index) => brand(`b${index}`, `Brand ${index + 1}`)));
  show("/crm/brands/?q=brand&status=nonsense&sort=price&page=0");
  await waitFor(() => expect(names()).toHaveLength(25));
  await user.click(button("Page 2"));
  await waitFor(() => expect(names()).toHaveLength(5));
  await user.click(button("Brand"));
  await waitFor(() => expect(params()).toMatchObject({ q: "brand", sort: "name:desc" }));
  expect(params().page).toBeUndefined();
  expect(names()[0]).toContain("Brand 30");

  await user.click(button(/Filters/));
  screen.getByRole("combobox", { name: "Status" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "All brands",
    "Active",
    "Inactive",
  ]);
  await user.click(screen.getByRole("option", { name: "Inactive" }));
  await screen.findByText("No brands match this search or filter.");
  expect(params()).toMatchObject({ q: "brand", sort: "name:desc", status: "inactive" });
  act(() => history.back());
  await waitFor(() => expect(names()).toHaveLength(25));
});

test("no matches clears search and filters, and a page past the end leads back to page 1", async () => {
  const user = userEvent.setup();
  show("/crm/brands/?q=zzz&status=active&sort=name:desc");
  await user.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({ sort: "name:desc" }));
  cleanup();
  show("/crm/brands/?page=9");
  await user.click(await screen.findByRole("button", { name: "Go to page 1" }));
  await waitFor(() => expect(names()).toHaveLength(2));
});

test("a failed list can be tried again", async () => {
  vi.mocked(api.getBrands).mockRejectedValueOnce(new ApiError(500, { requestId: "r-1" }));
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("Couldn't load the brands.Reference r-1");
  await userEvent.click(button("Try again"));
  await waitFor(() => expect(names()).toHaveLength(2));
});

test("staff who can only read see no actions, and without the right nothing is loaded", async () => {
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  show();
  await waitFor(() => expect(names()).toHaveLength(2));
  expect(screen.queryByRole("button", { name: /Add brand|Actions for/ })).toBeNull();
  expect(screen.queryByRole("columnheader", { name: "Actions" })).toBeNull();
  cleanup();

  serve([]);
  show();
  await screen.findByText("No brands yet.");
  expect(screen.queryByRole("button", { name: "Add brand" })).toBeNull();
  cleanup();

  vi.mocked(api.getBrands).mockClear();
  signIn(["dashboard.view"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getBrands).not.toHaveBeenCalled();
});

test("adds the first brand, and the focus has somewhere to go", async () => {
  const user = userEvent.setup();
  serve([]);
  show();
  await screen.findByText("No brands yet.");
  await user.click(button("Add brand"));
  await user.type(field("Name"), " Test Lamps ");
  serve([brand("b3", "Test Lamps")]);
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add brand" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.createBrand).toHaveBeenCalledExactlyOnceWith(
    { name: "Test Lamps", slug: "test-lamps", logoUploadId: null },
    expect.any(String),
  );
  expect(toast.success).toHaveBeenCalledExactlyOnceWith("Test Lamps added.");
  expect(names()).toEqual(["TLTest Lamps"]);
  await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
});

test("a taken name and address are said beside both fields", async () => {
  const user = userEvent.setup();
  const fields = {
    name: "Another brand already has this name.",
    slug: "Another brand already uses this address.",
  };
  vi.mocked(api.createBrand).mockRejectedValue(new ApiError(409, { code: "CONFLICT", message: "Taken.", fields }));
  show();
  await user.click(await screen.findByRole("button", { name: "Add brand" }));
  await user.type(field("Name"), "Philips");
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add brand" }));
  await screen.findByText(fields.name);
  for (const [name, message] of [
    ["Name", fields.name],
    ["Address on the website", fields.slug],
  ]) {
    const describedBy = field(name).getAttribute("aria-describedby")!.split(" ");
    expect(describedBy.map((id) => document.getElementById(id)?.textContent).join()).toContain(message);
  }
  expect(field("Name").value).toBe("Philips");
  expect(toast.success).not.toHaveBeenCalled();
});

test("editing sends only what changed", async () => {
  const user = userEvent.setup();
  show();
  await choose(user, "Philips", "Edit");
  await user.type(field("Name"), " India");
  expect(field("Address on the website").value).toBe("philips"); // an address that exists stays
  await user.click(button("Save changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateBrand).toHaveBeenLastCalledWith("b1", { updatedAt: PHILIPS.updatedAt, name: "Philips India" });
  await waitFor(() => expect(document.activeElement).toBe(button("Actions for Philips")));

  await choose(user, "Philips", "Edit");
  await user.click(button("Remove logo"));
  await user.click(button("Save changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateBrand).toHaveBeenLastCalledWith("b1", { updatedAt: PHILIPS.updatedAt, logoUploadId: null });

  await choose(user, "Philips", "Edit");
  await user.click(button("Save changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateBrand).toHaveBeenCalledTimes(2); // nothing changed, nothing sent
});

test("an edit of an old version: the latest one is loaded into the form", async () => {
  const user = userEvent.setup();
  vi.mocked(api.updateBrand).mockRejectedValueOnce(conflict());
  show();
  await choose(user, "Philips", "Edit");
  await user.type(field("Name"), "!");
  await user.click(button("Save changes"));
  const load = await screen.findByRole("button", { name: "Load the latest version" });

  // the old list isn't the latest version
  vi.mocked(api.getBrands).mockRejectedValueOnce(new ApiError(0, { code: "NETWORK", message: "No connection." }));
  await user.click(load);
  await screen.findByText("No connection.");
  expect(field("Name").value).toBe("Philips!");

  vi.mocked(api.updateBrand).mockRejectedValueOnce(conflict());
  await user.click(button("Save changes"));
  serve([{ ...PHILIPS, name: "Signify", updatedAt: NEWER }, TEST_LAMPS]);
  await user.click(await screen.findByRole("button", { name: "Load the latest version" }));
  await screen.findByRole("dialog", { name: "Edit Signify" });
  expect(field("Name").value).toBe("Signify");
  await user.type(field("Name"), " India");
  await user.click(button("Save changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateBrand).toHaveBeenLastCalledWith("b1", { updatedAt: NEWER, name: "Signify India" });
});

test("deactivating says what happens, is sent once, and the row can leave the list", async () => {
  const user = userEvent.setup();
  let finish = () => {};
  vi.mocked(api.updateBrand).mockReturnValue(
    new Promise((resolve) => (finish = () => resolve({ id: "b1", updatedAt: NEWER }))),
  );
  show("/crm/brands/?status=active");
  const dialog = await choose(user, "Philips", "Deactivate");
  expect(dialog.textContent).toContain(
    "Its 1,203 products (3 of them archived) keep the brand, and past orders don't change.",
  );
  expect(dialog.textContent).toContain("can't be chosen for new products");
  await user.dblClick(button("Deactivate"));
  await user.keyboard("{Escape}");
  expect(screen.getByRole("dialog")).toBeTruthy();
  expect(api.updateBrand).toHaveBeenCalledExactlyOnceWith("b1", { updatedAt: PHILIPS.updatedAt, isActive: false });
  serve([{ ...PHILIPS, isActive: false }, TEST_LAMPS]);
  finish();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(toast.success).toHaveBeenCalledExactlyOnceWith("Philips deactivated.");
  await screen.findByText("No brands match this search or filter.");
  await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
});

test("reactivating, and going back sends nothing", async () => {
  const user = userEvent.setup();
  show();
  await choose(user, "Test Lamps India", "Reactivate");
  await user.click(button("Go back"));
  await waitFor(() => expect(document.activeElement).toBe(button("Actions for Test Lamps India")));
  expect(api.updateBrand).not.toHaveBeenCalled();

  await choose(user, "Test Lamps India", "Reactivate");
  await user.click(button("Reactivate"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateBrand).toHaveBeenCalledExactlyOnceWith("b2", { updatedAt: TEST_LAMPS.updatedAt, isActive: true });
  expect(toast.success).toHaveBeenCalledExactlyOnceWith("Test Lamps India reactivated.");
});

test("a refused deactivation stays in the dialog: offline, then an old version", async () => {
  const user = userEvent.setup();
  vi.mocked(api.updateBrand)
    .mockRejectedValueOnce(new ApiError(0, { code: "NETWORK", message: "No connection to the server." }))
    .mockRejectedValueOnce(conflict());
  show();
  await choose(user, "Philips", "Deactivate");
  await user.click(button("Deactivate"));
  expect((await screen.findByRole("alert")).textContent).toBe("No connection to the server.");
  expect(screen.queryByRole("button", { name: "Load the latest version" })).toBeNull();
  await user.click(button("Deactivate"));
  const load = await screen.findByRole("button", { name: "Load the latest version" });

  serve([{ ...PHILIPS, productCount: 1, archivedCount: 0, updatedAt: NEWER }, TEST_LAMPS]);
  await user.click(load);
  await screen.findByText(/^Its 1 product keeps the brand/);
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(button("Deactivate"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateBrand).toHaveBeenLastCalledWith("b1", { updatedAt: NEWER, isActive: false });
});

test("someone else was faster: the dialog doesn't turn into the opposite question", async () => {
  const user = userEvent.setup();
  vi.mocked(api.updateBrand).mockRejectedValueOnce(conflict());
  show();
  await choose(user, "Philips", "Deactivate");
  await user.click(button("Deactivate"));
  serve([{ ...PHILIPS, isActive: false, updatedAt: NEWER }, TEST_LAMPS]);
  await user.click(await screen.findByRole("button", { name: "Load the latest version" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(toast.success).toHaveBeenCalledExactlyOnceWith("Philips is already inactive.");
  expect(api.updateBrand).toHaveBeenCalledOnce();
});

test("a brand that is gone", async () => {
  const user = userEvent.setup();
  vi.mocked(api.updateBrand).mockRejectedValueOnce(new ApiError(404, { code: "NOT_FOUND", message: "Not found." }));
  show();
  await choose(user, "Philips", "Deactivate");
  await user.click(button("Deactivate"));
  expect((await screen.findByRole("alert")).textContent).toContain("This brand doesn't exist any more.");
  serve([TEST_LAMPS]);
  await user.click(button("Load the latest version"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(names()).toHaveLength(1));
});
