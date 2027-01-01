// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ActivityList } from "@/app/crm/(app)/activity/activity-list";
import { actionText, fieldText, recordHref, recordText, valueText } from "@/components/crm/activity-text";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import type { PermissionKey } from "@/shared/permissions";

vi.mock("next/navigation", () => ({
  usePathname: () => "/crm/activity/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getActivity: vi.fn(),
}));

const entry: api.ActivityEntry = {
  id: "a1",
  createdAt: "2026-12-26T06:00:00.000Z",
  actor: { type: "STAFF", id: "s1", name: "Kiran Demo" },
  action: "variant.updated",
  record: { type: "product_variant", id: "v1", label: "LED-9W", openId: "p1" },
  changes: [
    { field: "customerPricePaise", before: 10000, after: 9000, hidden: false },
    { field: "costPricePaise", before: null, after: null, hidden: true },
  ],
};
const answer = (items: api.ActivityEntry[]) => ({
  ...{ items, page: 1, pageSize: 25, total: items.length },
  staff: [{ id: "00000000-0000-7000-8000-000000000001", name: "Kiran Demo" }],
});

const signIn = (...permissions: PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({ id: "me", name: "Me", role: "x", permissions, mustChangePassword: false });

const show = (search = "") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NuqsTestingAdapter searchParams={search}>
        <ActivityList />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  signIn("activity.view");
  vi.mocked(api.getActivity).mockResolvedValue(answer([entry]));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("an entry says who, what and when, and opens to what changed", async () => {
  show();
  const link = await screen.findByRole("link", { name: "LED-9W" });
  expect(link.getAttribute("href")).toBe("/crm/products/view?id=p1");
  const row = within(link.closest("tr")!);
  expect(row.getByText("Kiran Demo")).toBeTruthy();
  expect(row.getByText("Edited a variant")).toBeTruthy();
  expect(row.getByText("26-12-2026 11:30")).toBeTruthy();
  await userEvent.click(row.getByText("2 changes"));
  expect(row.getByText("₹100.00").tagName).toBe("DEL");
  expect(row.getByText("₹90.00").tagName).toBe("INS");
  expect(row.getByText("Changed. The values are not shown here.")).toBeTruthy();
});

test("the filters in the address reach the API, and a day that doesn't exist doesn't", async () => {
  show("?entityType=vendor&entityId=v9&action=vendor.updated&from=2026-02-30&to=2026-03-01&page=2&staffId=wrong");
  await screen.findByRole("link", { name: "LED-9W" });
  expect(api.getActivity).toHaveBeenCalledWith(
    expect.objectContaining({
      ...{ entityType: "vendor", entityId: "v9", action: "vendor.updated" },
      ...{ from: null, to: "2026-03-01", page: 2, staffId: null },
    }),
  );
});

test("without the right nothing is asked for", async () => {
  signIn("settings.manage");
  show();
  await screen.findByText("You don't have access to this. Ask the owner.");
  expect(api.getActivity).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Go to Settings" }).getAttribute("href")).toBe("/crm/settings");
});

test("a failure can be tried again", async () => {
  vi.mocked(api.getActivity).mockRejectedValueOnce(new ApiError(500));
  show();
  await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await screen.findByRole("link", { name: "LED-9W" });
});

test("values are written for people", () => {
  expect(valueText("gstRateBp", 1800)).toBe("18%");
  expect(valueText("allowedGstRatesBp", [0, 500])).toBe("0%\n5%");
  expect(valueText("isActive", false)).toBe("No");
  expect(valueText("specs", [])).toBe("–");
  expect(valueText("status", "DEACTIVATED")).toBe("Deactivated");
  expect(valueText("address.stateCode", "24")).toBe("Gujarat");
  expect(valueText("archivedAt", "2026-12-26 06:00:00.000000")).toBe("26-12-2026 11:30");
  expect(valueText("vendorInvoiceDate", "2026-12-26")).toBe("26-12-2026");
  // numbers that look like a date
  expect(valueText("vendorInvoiceNumber", "2026-27-01")).toBe("2026-27-01");
  expect(valueText("vendorInvoiceDate", "2026-27-01")).toBe("2026-27-01");
  expect(valueText("permissionKeys", ["activity.view"])).toBe("View the activity log");
  expect(["lowStockLevel", "address.city", "subtotalPaise", "hsnCode"].map(fieldText)).toEqual([
    ...["Low stock level", "City", "Subtotal", "HSN code"],
  ]);
  // brands and the notification settings are not in the CRM any more: old entries have words, but no link
  const brand = { type: "brand", id: "b", openId: "b", label: "A & B" };
  const notifications = { type: "settings", id: "n", openId: "notifications", label: "notifications" };
  expect(actionText("brand.updated")).toBe("Edited a brand");
  expect([brand, notifications].map(recordText)).toEqual([
    { kind: "Brand", label: "A & B" },
    { kind: "Settings", label: "Notifications" },
  ]);
  expect([brand, notifications].map(recordHref)).toEqual([undefined, undefined]);
  expect(fieldText("staffAlertEmails")).toBe("Alert emails for staff");
  expect(recordHref({ type: "category", id: "c", openId: "c", label: "A & B" })).toBe("/crm/categories/?q=A%20%26%20B");
  expect(recordHref({ type: "vendor", id: "b", openId: null, label: null })).toBeUndefined();
});
