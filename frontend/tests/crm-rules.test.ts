import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { newOrdersLamp, stockLamp, waitingLamp } from "@/app/crm/(app)/lamps";
import { compare } from "@/app/crm/(app)/sales";
import { firstPage, isOpen, menuFor } from "@/components/crm/menu";
import { pageNumbers } from "@/components/crm/pagination";
import { DEFAULT_ROLES } from "@/shared/permissions";
import { orderStepSchema, type OrderStepForm } from "@/shared/schemas/order-step";
import { vendorSchema } from "@/shared/schemas/vendor";

beforeEach(() => void vi.useFakeTimers({ now: new Date("2026-12-26T06:00:00Z") }));
afterEach(() => void vi.useRealTimers());

const labels = (role: string) =>
  menuFor(DEFAULT_ROLES[role]).map((group) => [group.label, ...group.entries.map((entry) => entry.label)]);

test("the menu shows only what a role may open, without empty groups", () => {
  expect(labels("Owner").flat()).toHaveLength(5 + 14);
  expect(labels("Manager").at(-1)).toEqual(["Admin", "Activity log"]);
  expect(labels("Sales / Orders")).toEqual([
    [undefined, "Dashboard"],
    ["Sell", "Orders", "Enquiries", "Customers", "Retailers"],
    ["Catalogue", "Products", "Categories"],
    ["Stock", "Inventory"],
  ]);
  expect(menuFor([])).toEqual([]);
});

test("a page inside a section keeps the section marked, the dashboard only itself", () => {
  const [dashboard, orders] = menuFor(["dashboard.view", "orders.view"]).flatMap((group) => group.entries);
  expect([isOpen(dashboard, "/crm/"), isOpen(dashboard, "/crm/orders/")]).toEqual([true, false]);
  expect([isOpen(orders, "/crm/orders/view/"), isOpen(orders, "/crm/")]).toEqual([true, false]);
});

test("the CRM starts on the first page a role may open", () => {
  expect(firstPage(DEFAULT_ROLES.Manager).href).toBe("/crm/");
  expect(firstPage(["orders.view", "activity.view"]).href).toBe("/crm/orders/");
  expect(firstPage(["activity.view"]).href).toBe("/crm/activity/");
  expect(firstPage([]).href).toBe("/crm/account/");
});

const form = (delivery: Partial<OrderStepForm["delivery"]>): OrderStepForm => ({
  note: " ",
  receiverName: "",
  delivery: {
    method: "",
    carrierName: "",
    trackingNumber: "",
    vehicleNumber: "",
    ewayBillNumber: "",
    expectedDeliveryDate: "2026-12-28",
    ...delivery,
  },
});

function wrongFields(delivery: Partial<OrderStepForm["delivery"]>, totalPaise = 4_000_000) {
  const result = orderStepSchema("DISPATCHED", totalPaise).safeParse(form(delivery));
  return result.success ? [] : result.error.issues.map((issue) => issue.path.at(-1));
}

test("dispatch: each method asks for its own fields", () => {
  expect(wrongFields({})).toEqual(["method"]);
  // everything that is missing is said at once, not in two rounds
  expect(wrongFields({ expectedDeliveryDate: "" }, 5_000_001)).toEqual([
    "method",
    "expectedDeliveryDate",
    "ewayBillNumber",
  ]);
  expect(wrongFields({ method: "COURIER" })).toEqual(["carrierName", "trackingNumber"]);
  expect(wrongFields({ method: "TRANSPORT" })).toEqual(["carrierName", "trackingNumber"]);
  expect(wrongFields({ method: "OWN_VEHICLE" })).toEqual(["vehicleNumber"]);
});

test("dispatch: the date can be today, not earlier", () => {
  const van = { method: "OWN_VEHICLE", vehicleNumber: "GJ05AB1234" } as const;
  expect(wrongFields({ ...van, expectedDeliveryDate: "2026-12-26" })).toEqual([]);
  expect(wrongFields({ ...van, expectedDeliveryDate: "2026-12-25" })).toEqual(["expectedDeliveryDate"]);
  expect(wrongFields({ ...van, expectedDeliveryDate: "" })).toContain("expectedDeliveryDate");
});

test("dispatch: the e-way bill is asked for only above 50,000 rupees", () => {
  const van = { method: "OWN_VEHICLE", vehicleNumber: "GJ05AB1234" } as const;
  expect(wrongFields(van, 5_000_000)).toEqual([]);
  expect(wrongFields(van, 5_000_001)).toEqual(["ewayBillNumber"]);
  expect(wrongFields({ ...van, ewayBillNumber: "1234 5678 9012" }, 5_000_001)).toEqual([]);
});

test("dispatch: what was typed for another method isn't sent", () => {
  const typed = form({ method: "OWN_VEHICLE", vehicleNumber: "gj05ab1234", carrierName: "Old", trackingNumber: "1" });
  expect(orderStepSchema("DISPATCHED", 100).parse(typed)).toEqual({
    note: undefined,
    receiverName: undefined,
    delivery: {
      method: "OWN_VEHICLE",
      carrierName: null,
      trackingNumber: null,
      vehicleNumber: "GJ05AB1234",
      ewayBillNumber: null,
      expectedDeliveryDate: "2026-12-28",
    },
  });
});

test("the other steps need no delivery details", () => {
  expect(orderStepSchema("CONFIRMED", 9_000_000).parse(form({})).delivery).toBeUndefined();
});

test("a vendor needs only a name, and what is filled in must be right", () => {
  const empty = Object.fromEntries(Object.keys(vendorSchema.shape).map((key) => [key, ""]));
  expect(vendorSchema.parse({ ...empty, name: " Ravi Cables " })).toMatchObject({ name: "Ravi Cables", mobile: null });
  expect(vendorSchema.parse({ ...empty, name: "Ravi", mobile: "99983 20254" }).mobile).toBe("+919998320254");
  const wrong = vendorSchema.safeParse({ ...empty, mobile: "12345", pincode: "12" });
  expect(wrong.error?.issues.map((issue) => issue.path[0])).toEqual(["name", "mobile", "pincode"]);
});

test("the lamps change colour when docs/crm-style.md §7.4 says so", () => {
  expect(newOrdersLamp(0).tone).toBe("success");
  expect(newOrdersLamp(3)).toEqual({ tone: "warning", text: "3 to confirm" });
  expect(waitingLamp("packed", null, 2).tone).toBe("success");
  expect(waitingLamp("packed", "2026-12-25T06:00:00Z", 2)).toEqual({
    tone: "warning",
    text: "Oldest packed yesterday",
  });
  expect(waitingLamp("packed", "2026-12-24T06:00:00Z", 2)).toEqual({
    tone: "danger",
    text: "Oldest packed 2 days ago",
  });
  expect(stockLamp({ low: 6, out: 2 }).tone).toBe("danger");
  expect(stockLamp({ low: 6, out: 0 })).toEqual({ tone: "warning", text: "6 running low" });
});

test("page numbers keep the first, the last and the neighbours; 0 is a gap", () => {
  expect(pageNumbers(1, 1)).toEqual([1]);
  expect(pageNumbers(3, 5)).toEqual([1, 2, 3, 4, 5]);
  expect(pageNumbers(5, 10)).toEqual([1, 0, 4, 5, 6, 0, 10]);
  expect(pageNumbers(4, 10)).toEqual([1, 2, 3, 4, 5, 0, 10]);
});

test("sales against the time before", () => {
  expect(compare(150_00, 100_00, "last week")).toBe("₹50 more than last week");
  expect(compare(100_00, 150_00, "last week")).toBe("₹50 less than last week");
  expect(compare(100_00, 0, "last week")).toBe("Nothing sold in last week");
});
