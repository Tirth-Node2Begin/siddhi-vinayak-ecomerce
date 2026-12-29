// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { lastVendorList } from "@/app/crm/(app)/vendors/last-list";
import { VendorForm } from "@/app/crm/(app)/vendors/new/vendor-form";
import { VendorsList } from "@/app/crm/(app)/vendors/vendors-list";
import { VendorView } from "@/app/crm/(app)/vendors/view/vendor-view";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";
import { signedIn, VENDOR } from "./vendor-example";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast, dismissSuccessToasts: vi.fn() }));
vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getVendors: vi.fn(),
  getVendor: vi.fn(),
  createVendor: vi.fn(),
  updateVendor: vi.fn(),
}));

const NEWER = "2026-12-29T07:00:00.000Z";
const PAGE = `/crm/vendors/view/?id=${VENDOR.id}`;
const TAKEN = "Test Cables already has this GSTIN.";

const signIn = (permissions: readonly PermissionKey[]) => vi.mocked(api.getMe).mockResolvedValue(signedIn(permissions));
const serve = (items: api.Vendor[], total = items.length) =>
  vi.mocked(api.getVendors).mockImplementation(async ({ page = 1 }) => ({ items, page, pageSize: 25, total }));
const params = () => Object.fromEntries(new URLSearchParams(location.search));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const conflict = () => new ApiError(409, { code: "VERSION_CONFLICT", message: "This vendor has changed." });

function show(page: ReactNode, address: string) {
  history.replaceState(null, "", address);
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NuqsAdapter>{page}</NuqsAdapter>
    </QueryClientProvider>,
  );
}
const showList = (address = "/crm/vendors/") => show(<VendorsList />, address);
const showForm = () => show(<VendorForm />, "/crm/vendors/new/");
const showVendor = (address = PAGE) => show(<VendorView />, address);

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
  serve([VENDOR]);
  vi.mocked(api.getVendor).mockResolvedValue(VENDOR);
  vi.mocked(api.createVendor).mockResolvedValue({ id: "v2", updatedAt: NEWER });
  vi.mocked(api.updateVendor).mockResolvedValue({ id: VENDOR.id, updatedAt: NEWER });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("list: a row opens the vendor, and the filter and page are in the address", async () => {
  const user = userEvent.setup();
  serve([VENDOR], 60);
  showList("/crm/vendors/?q=test&active=nonsense&page=0");
  const link = await screen.findByRole("link", { name: /Test Cables/ });
  expect(link.getAttribute("href")).toBe(PAGE);
  expect(screen.getByRole("cell", { name: "Active" })).toBeTruthy();
  expect(api.getVendors).toHaveBeenLastCalledWith({ q: "test", active: undefined, page: 1 });

  await user.click(button("Page 2"));
  await waitFor(() => expect(params()).toMatchObject({ q: "test", page: "2" }));
  await waitFor(() => expect(lastVendorList()).toContain("page=2"));
  await user.click(button(/Filters/));
  within(screen.getByRole("dialog", { name: "Filters" }))
    .getByRole("combobox", { name: "Status" })
    .focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Inactive" }));
  await waitFor(() => expect(params()).toEqual({ q: "test", active: "false" }));
  await waitFor(() => expect(api.getVendors).toHaveBeenLastCalledWith({ q: "test", active: false, page: 1 }));
});

test("list: none yet, no match, a page past the end and an error are told apart", async () => {
  serve([]);
  showList();
  await screen.findByText("No vendors yet.");
  expect(screen.getAllByRole("link", { name: "Add vendor" })).toHaveLength(1);
  cleanup();

  signIn(DEFAULT_ROLES.Accounts);
  showList();
  await screen.findByText("They appear here as soon as someone adds one.");
  expect(screen.queryByRole("link", { name: "Add vendor" })).toBeNull();
  cleanup();

  showList("/crm/vendors/?q=zzz&active=true");
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await waitFor(() => expect(params()).toEqual({}));
  cleanup();

  serve([], 30);
  showList("/crm/vendors/?page=9&active=true");
  await userEvent.click(await screen.findByRole("button", { name: "Go to page 1" }));
  await waitFor(() => expect(params()).toEqual({ active: "true" }));
  cleanup();

  vi.mocked(api.getVendors).mockRejectedValue(new ApiError(500, { requestId: "ref-1" }));
  showList();
  expect((await screen.findByRole("alert")).textContent).toContain("ref-1");
});

test("without the right nothing is asked for", async () => {
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  for (const open of [showList, showVendor, showForm]) {
    open();
    await screen.findByText(/don't have access/);
    cleanup();
  }
  expect(api.getVendors).not.toHaveBeenCalled();
  expect(api.getVendor).not.toHaveBeenCalled();
});

test("add: a taken GSTIN lands on its field, a repeat has the same key, and the new vendor opens", async () => {
  const user = userEvent.setup();
  vi.mocked(api.createVendor)
    .mockRejectedValueOnce(new ApiError(0, { code: "NETWORK", message: "No connection." }))
    .mockRejectedValueOnce(new ApiError(409, { code: "CONFLICT", message: TAKEN, fields: { gstin: TAKEN } }));
  showForm();
  await user.type(field("Name"), " New Vendor ");
  await user.type(field("GSTIN"), VENDOR.gstin!);
  await user.click(button("Save vendor"));
  await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
  await user.click(button("Save vendor"));
  await screen.findByText(TAKEN);
  await waitFor(() => expect(document.activeElement).toBe(field("GSTIN")));
  expect(field("Name").value).toBe(" New Vendor ");
  expect(router.replace).not.toHaveBeenCalled();

  await user.clear(field("GSTIN"));
  await user.click(button("Save vendor"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith("/crm/vendors/view/?id=v2"));
  const calls = vi.mocked(api.createVendor).mock.calls;
  expect(calls).toHaveLength(3);
  expect(calls[1]).toEqual(calls[0]);
  expect(calls[2][1]).not.toBe(calls[0][1]);
  expect(calls[2][0]).toEqual({
    ...{ name: "New Vendor", contactPerson: null, mobile: null, email: null, gstin: null },
    ...{ addressLine1: null, city: null, stateCode: null, pincode: null, notes: null },
  });
});

test("add: leaving asks first", async () => {
  const user = userEvent.setup();
  showForm();
  await user.type(field("Name"), "New");
  await user.click(screen.getByRole("link", { name: "Vendors" }));
  await user.click(await screen.findByRole("button", { name: "Stay here" }));
  expect(field("Name").value).toBe("New");
});

test("page: the details, and the purchases lead to their pages", async () => {
  showVendor();
  await screen.findByRole("heading", { level: 1, name: "Test Cables" });
  for (const text of [
    "27AAPFU0939F1ZV",
    "Meera Test",
    "+91 90000 00207",
    "Closed on Sunday",
    "₹590.00",
    "26-12-2026",
  ]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.getByText(/1 Test Road/).textContent).toBe("1 Test Road\nSurat 395003\nGujarat");
  const href = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
  expect(href("PUR-000045")).toBe("/crm/purchases/view/?id=60000000-0000-4000-8000-000000000001");
  expect(href("All 12 purchases")).toBe(`/crm/purchases/?vendor=${VENDOR.id}`);
});

test("page: who may only look finds no buttons", async () => {
  signIn(DEFAULT_ROLES.Accounts);
  showVendor();
  await screen.findByRole("heading", { name: "Test Cables" });
  for (const name of ["Edit", "Deactivate"]) expect(screen.queryByRole("button", { name })).toBeNull();
});

test("page: a vendor that isn't there, a broken link and an error", async () => {
  vi.mocked(api.getVendor).mockResolvedValueOnce(null);
  showVendor();
  await screen.findByText("This vendor doesn't exist.");
  cleanup();
  showVendor("/crm/vendors/view/?id=1");
  await screen.findByText("This link doesn't lead to a vendor.");
  cleanup();
  vi.mocked(api.getVendor).mockRejectedValueOnce(new ApiError(500, { requestId: "ref-2" }));
  showVendor();
  expect((await screen.findByRole("alert")).textContent).toContain("ref-2");
});

test("edit: sends only what changed, shows a taken GSTIN and offers the latest version", async () => {
  const user = userEvent.setup();
  vi.mocked(api.updateVendor)
    .mockRejectedValueOnce(new ApiError(409, { code: "CONFLICT", message: TAKEN, fields: { gstin: TAKEN } }))
    .mockRejectedValueOnce(conflict());
  showVendor();
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  await screen.findByRole("dialog", { name: "Edit Test Cables" });
  expect(field("Mobile number").value).toBe("9000000207");
  await user.clear(field("City"));
  await user.click(button("Save changes"));
  await screen.findByText(TAKEN, { selector: "[id$=-error]" });
  expect(api.updateVendor).toHaveBeenLastCalledWith(VENDOR.id, { updatedAt: VENDOR.updatedAt, city: null });

  await user.type(field("GSTIN"), " "); // the message goes as soon as the field changes
  await user.click(button("Save changes"));
  await screen.findByText("What you changed here will be lost.");
  vi.mocked(api.getVendor).mockResolvedValue({ ...VENDOR, name: "Test Wires", updatedAt: NEWER });
  await user.click(button("Load the latest version"));
  await waitFor(() => expect(field("Name").value).toBe("Test Wires"));
  expect(field("City").value).toBe("Surat");
  await user.type(field("Name"), "!");
  await user.click(button("Save changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateVendor).toHaveBeenLastCalledWith(VENDOR.id, { updatedAt: NEWER, name: "Test Wires!" });
});

test("deactivate and reactivate ask first, and an old version is loaded again", async () => {
  const user = userEvent.setup();
  showVendor();
  await user.click(await screen.findByRole("button", { name: "Deactivate" }));
  expect(api.updateVendor).not.toHaveBeenCalled();
  vi.mocked(api.updateVendor).mockRejectedValueOnce(conflict());
  const dialog = within(await screen.findByRole("dialog", { name: "Deactivate Test Cables?" }));
  await user.click(dialog.getByRole("button", { name: "Deactivate" }));
  vi.mocked(api.getVendor).mockResolvedValue({ ...VENDOR, updatedAt: NEWER });
  await user.click(await dialog.findByRole("button", { name: "Load the latest version" }));
  await waitFor(() => expect(dialog.queryByRole("alert")).toBeNull());
  vi.mocked(api.getVendor).mockResolvedValue({ ...VENDOR, isActive: false });
  await user.click(dialog.getByRole("button", { name: "Deactivate" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateVendor).toHaveBeenLastCalledWith(VENDOR.id, { updatedAt: NEWER, isActive: false });

  await user.click(await screen.findByRole("button", { name: "Reactivate" }));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reactivate" }));
  await waitFor(() =>
    expect(api.updateVendor).toHaveBeenLastCalledWith(VENDOR.id, { updatedAt: VENDOR.updatedAt, isActive: true }),
  );
});
