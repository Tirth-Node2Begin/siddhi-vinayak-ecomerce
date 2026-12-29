// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { VendorPicker, type VendorChoice } from "@/components/crm/vendor-picker";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { signedIn, VENDOR } from "./vendor-example";

vi.mock("@/components/ui/toaster", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
  dismissSuccessToasts: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getVendors: vi.fn(),
  createVendor: vi.fn(),
}));

const onSubmit = vi.fn();
const onChange = vi.fn();
const picker = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Vendor" });

/** Stands for the form of a purchase. */
function Purchase() {
  const [vendor, setVendor] = useState<VendorChoice | null>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <VendorPicker
        aria-label="Vendor"
        value={vendor}
        onChange={(next) => {
          onChange(next);
          setVendor(next);
        }}
      />
      <input aria-label="Invoice number" />
    </form>
  );
}

function show(permissions: Parameters<typeof signedIn>[0] = ["purchases.view", "purchases.manage"]) {
  vi.mocked(api.getMe).mockResolvedValue(signedIn(permissions));
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Purchase />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = () => {}; // jsdom has none of these
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.mocked(api.getVendors).mockResolvedValue({ items: [VENDOR], page: 1, pageSize: 10, total: 1 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("offers active vendors and chooses one with the keyboard", async () => {
  const user = userEvent.setup();
  show();
  await user.type(picker(), "cables");
  await waitFor(() => expect(api.getVendors).toHaveBeenLastCalledWith({ q: "cables", pageSize: 10, active: true }));
  await screen.findByRole("option", { name: /Test Cables/ });
  await waitFor(() => expect(screen.queryByText("Searching…")).toBeNull());
  await user.keyboard("{Enter}");
  expect(onChange).toHaveBeenCalledExactlyOnceWith(VENDOR);
  expect(picker().value).toBe("Test Cables");
  expect(onSubmit).not.toHaveBeenCalled();
});

test("a vendor added here is chosen, and nothing else of the form changes", async () => {
  const user = userEvent.setup();
  const taken = "Test Cables already has this GSTIN.";
  vi.mocked(api.createVendor)
    .mockRejectedValueOnce(new ApiError(409, { code: "CONFLICT", message: taken, fields: { gstin: taken } }))
    .mockResolvedValue({ id: "v2", updatedAt: VENDOR.updatedAt });
  show();
  await user.type(screen.getByRole("textbox", { name: "Invoice number" }), "INV-1");
  await user.click(picker());
  await user.click(await screen.findByRole("option", { name: "Add new vendor" }));

  const dialog = within(await screen.findByRole("dialog", { name: "Add vendor" }));
  await user.type(dialog.getByRole("textbox", { name: "Name" }), "New Vendor");
  const gstin = dialog.getByRole<HTMLInputElement>("textbox", { name: "GSTIN" });
  await user.type(gstin, "27aapfu0939f1zv");
  await user.click(dialog.getByRole("button", { name: "Add vendor" }));
  expect(await dialog.findByText(taken, { selector: "[id$=-error]" })).toBeTruthy();
  await waitFor(() => expect(document.activeElement).toBe(gstin));
  expect(onChange).not.toHaveBeenCalled();

  await user.clear(gstin);
  await user.click(dialog.getByRole("button", { name: "Add vendor" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(onChange).toHaveBeenCalledOnce();
  expect(onChange.mock.lastCall![0]).toMatchObject({ id: "v2", name: "New Vendor", gstin: null, isActive: true });
  expect(picker().value).toBe("New Vendor");
  expect(document.activeElement).toBe(picker());
  expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Invoice number" }).value).toBe("INV-1");
  expect(onSubmit).not.toHaveBeenCalled();
});

test("only who may manage purchases can add one", async () => {
  show(["purchases.view"]);
  await waitFor(() => expect(api.getMe).toHaveBeenCalled());
  await userEvent.click(picker());
  await screen.findByRole("option", { name: /Test Cables/ });
  expect(screen.queryByRole("option", { name: "Add new vendor" })).toBeNull();
});
