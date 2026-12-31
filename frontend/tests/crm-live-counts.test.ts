import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getDashboard, getOrder } from "@/lib/crm-api";

// The dashboard still takes orders from the sample; everything about retailers must be the live queue, and low stock the live count.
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
    if (url.includes("/crm/inventory?")) return json(200, { items: [], total: 5, counts: { low: 3, out: 2 } });
    return json(404, { error: { code: "NOT_FOUND", message: "We could not find that." } });
  });
});
afterEach(() => vi.unstubAllGlobals());

test("the waiting retailers come from the pending queue: count, oldest date and the link to the application", async () => {
  const now = await getDashboard("week");
  expect(now.retailersWaiting).toEqual({ count: 8, oldestSubmittedAt: "2020-01-01T10:00:00.000Z" });
  expect(now.attention[0]).toMatchObject({ kind: "REVIEW_RETAILER", id: RETAILER, title: "Demo Switch House" });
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

test("an order comes from the server; only one it doesn't have is a sample", async () => {
  const sample = (await getDashboard("week")).recentOrders![0];
  expect((await getOrder(sample.id))?.isSample).toBe(true);
  expect(await getOrder(RETAILER)).toBeNull();
  vi.stubGlobal("fetch", async () => json(200, { ...sample, orderNumber: "SV-LIVE" }));
  const live = await getOrder(sample.id);
  expect([live?.orderNumber, live?.isSample]).toEqual(["SV-LIVE", undefined]);
});

test("low stock comes from the list that its tile opens, and only for a role that may see it", async () => {
  expect((await getDashboard("week")).lowStock).toBeUndefined();
  expect(asked.some((url) => url.includes("/crm/inventory"))).toBe(false);
  permissions = ["dashboard.view", "catalog.view"];
  expect((await getDashboard("week")).lowStock).toEqual({ low: 3, out: 2 });
  expect(asked.at(-1)).toContain("stock=low");
});
