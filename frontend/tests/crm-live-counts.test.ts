import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getDashboard, getOrder, getOrders } from "@/lib/crm-api";

// Every count on the dashboard must be the live one. Only the sales chart is still a sample.
const RETAILER = "22222222-2222-7222-8222-222222222222";
let permissions: string[];
const asked: string[] = [];

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  permissions = ["dashboard.view", "orders.view", "customers.view"];
  asked.length = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url);
    if (url.endsWith("/crm/auth/me")) return json(200, { id: "s", name: "Meera", role: "Manager", permissions });
    if (url.includes("/crm/retailers?")) {
      const item = { id: RETAILER, businessName: "Demo Switch House", submittedAt: "2020-01-01T10:00:00.000Z" };
      return json(200, { items: [item], page: 1, pageSize: 5, total: 8 });
    }
    if (url.includes("/crm/orders?")) {
      const query = new URL(url, "http://x").searchParams;
      const status = query.get("status") ?? "DELIVERED";
      const totals: Record<string, number> = { PLACED: 7, CONFIRMED: 2, PACKED: 1, "DISPATCHED,OUT_FOR_DELIVERY": 4 };
      const refund = query.get("paymentStatus") === "REFUND_PENDING";
      const item = {
        id: `${refund ? "REFUND" : status}-1`,
        orderNumber: `SV-${refund ? "REFUND" : status}`,
        status: refund ? "CANCELLED" : status,
        paymentStatus: refund ? "REFUND_PENDING" : "UNPAID",
        statusSince: status === "PACKED" ? "2019-01-01T10:00:00.000Z" : "2026-01-01T10:00:00.000Z",
      };
      const total = refund ? 1 : query.has("from") ? 3 : (totals[status] ?? 50);
      return json(200, { items: [item], page: 1, pageSize: 5, total });
    }
    if (url.includes("/crm/inventory?")) return json(200, { items: [], total: 5, counts: { low: 3, out: 2 } });
    return json(404, { error: { code: "NOT_FOUND", message: "We could not find that." } });
  });
});
afterEach(() => vi.unstubAllGlobals());

test("the waiting retailers come from the pending queue: count, oldest date and the link to the application", async () => {
  const now = await getDashboard("week");
  expect(now.retailersWaiting).toEqual({ count: 8, oldestSubmittedAt: "2020-01-01T10:00:00.000Z" });
  expect(now.attention[1]).toMatchObject({ kind: "REVIEW_RETAILER", id: RETAILER, title: "Demo Switch House" });
  // the seven that don't fit into the answer are counted too
  permissions = ["dashboard.view", "orders.view"];
  const without = await getDashboard("week");
  expect(now.attentionTotal - without.attentionTotal).toBe(8);
});

test("a role that may not see customers neither asks for them nor gets the part", async () => {
  permissions = ["dashboard.view", "orders.view"];
  const now = await getDashboard("week");
  expect(now.retailersWaiting).toBeUndefined();
  expect(now.attention.some((item) => item.kind === "REVIEW_RETAILER")).toBe(false);
  expect(asked.some((url) => url.includes("/crm/retailers"))).toBe(false);
});

test("the order counts are the totals of the lists that their tiles open", async () => {
  const now = await getDashboard("week");
  expect(now.newOrders).toEqual({ today: 3, toConfirm: 7 });
  expect(now.openOrders).toEqual({ toConfirm: 7, toPack: 2, toDispatch: 1, onTheWay: 4 });
  expect(now.toDispatch).toEqual({ count: 1, oldestPackedAt: "2019-01-01T10:00:00.000Z" });
  expect(now.attention[0]).toMatchObject({ kind: "DISPATCH_ORDER", id: "PACKED-1", title: "SV-PACKED" });
  expect(now.attention.map((item) => item.kind)).toContain("REFUND_ORDER");
  expect(now.attentionTotal).toBe(7 + 2 + 1 + 1 + 8);
  expect(now.recentOrders).toHaveLength(1);
});

test("a role that may not see orders neither asks for them nor gets their parts", async () => {
  permissions = ["dashboard.view", "customers.view"];
  const now = await getDashboard("week");
  expect([now.newOrders, now.toDispatch, now.openOrders, now.recentOrders]).toEqual(Array(4).fill(undefined));
  expect(asked.some((url) => url.includes("/crm/orders"))).toBe(false);
});

test("an order the server doesn't have doesn't exist, and several statuses go as one value", async () => {
  expect(await getOrder(RETAILER)).toBeNull();
  await getOrders({ status: ["PLACED", "PACKED"], q: "" });
  expect(asked.at(-1)).toBe("/api/v1/crm/orders?status=PLACED%2CPACKED");
});

test("low stock comes from the list that its tile opens, and only for a role that may see it", async () => {
  expect((await getDashboard("week")).lowStock).toBeUndefined();
  expect(asked.some((url) => url.includes("/crm/inventory"))).toBe(false);
  permissions = ["dashboard.view", "catalog.view"];
  expect((await getDashboard("week")).lowStock).toEqual({ low: 3, out: 2 });
  expect(asked.at(-1)).toContain("stock=low");
});
