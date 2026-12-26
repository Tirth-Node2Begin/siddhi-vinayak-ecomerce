import { describe, expect, it } from "vitest";

import type { Viewer } from "@/server/auth/viewer";
import { listProducts } from "@/server/services/catalog.service";
import { parseListingQuery } from "@/shared/schemas/listing";

const visitor: Viewer = { kind: "VISITOR", buyerType: "CUSTOMER" };
const retailer: Viewer = { kind: "USER", userId: "u1", buyerType: "RETAILER", name: "Shop" };
const q = (p: Record<string, string | string[]> = {}) => parseListingQuery(p);
const names = (r: Awaited<ReturnType<typeof listProducts>>) => r.items.map((p) => p.slug);

describe("listProducts", () => {
  it("includes sub-categories when listing a top category", async () => {
    const r = await listProducts({ kind: "category", slug: "lighting" }, q(), visitor);
    expect(r.total).toBe(7);
    expect(r.facets.categories.map((f) => f.value)).toEqual(["street-lights", "flood-lights", "high-bay-lights", "sensors-controls"]);
  });

  it("ORs values within one spec and ANDs across filters", async () => {
    const lighting = { kind: "category", slug: "lighting" } as const;
    const w = await listProducts(lighting, q({ "opt.Wattage": ["70 W", "50 W"] }), visitor);
    expect(names(w).sort()).toEqual(["philips-led-flood-light-slim", "raw-crs70-led-street-light"]);
    const both = await listProducts(lighting, q({ "opt.Wattage": "100 W", brand: "philips" }), visitor);
    expect(names(both).sort()).toEqual(["philips-led-flood-light-slim", "philips-led-high-bay-light"]);
  });

  it("computes each facet without its own filter", async () => {
    const r = await listProducts({ kind: "category", slug: "lighting" }, q({ brand: "philips" }), visitor);
    expect(r.total).toBe(2);
    // Other brands stay visible with their own counts so the buyer can add them.
    expect(r.facets.brands.find((b) => b.value === "agni")?.count).toBe(1);
    expect(r.facets.brands.find((b) => b.value === "philips")).toMatchObject({ count: 2, selected: true });
  });

  it("filters and sorts on the price the viewer sees", async () => {
    const asc = await listProducts({ kind: "all" }, q({ sort: "price-asc" }), visitor);
    const prices = asc.items.map((p) => (p.kind === "BUYABLE" ? p.variants[p.defaultVariant].price.amountPaise : Infinity));
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);

    const band = await listProducts({ kind: "all" }, q({ min: "1000", max: "3000" }), visitor);
    for (const p of band.items) {
      if (p.kind !== "BUYABLE") throw new Error("quote items have no price and must not match a price filter");
      const min = Math.min(...p.variants.map((v) => v.price.amountPaise));
      expect(min).toBeGreaterThanOrEqual(100000);
      expect(min).toBeLessThanOrEqual(300000);
    }
  });

  it("puts quote-only items last when sorting by price", async () => {
    const r = await listProducts({ kind: "category", slug: "switchgear-panels" }, q({ sort: "price-desc" }), visitor);
    expect(r.items.slice(-2).every((p) => p.kind === "QUOTE")).toBe(true);
  });

  it("pages results and clamps an out-of-range page", async () => {
    const p2 = await listProducts({ kind: "all" }, q({ page: "2" }), visitor);
    expect(p2.page).toBe(2);
    expect(p2.items.length).toBe(p2.total - 12);
    const far = await listProducts({ kind: "all" }, q({ page: "99" }), visitor);
    expect(far.page).toBe(far.pageCount);
  });

  it("never exposes retailer or cost prices to a visitor, and gives retailers trade prices", async () => {
    const pub = JSON.stringify(await listProducts({ kind: "all" }, q(), visitor));
    expect(pub).not.toMatch(/retailerPrice|costPrice|customerPrice|"isTradePrice":true/);
    const trade = await listProducts({ kind: "all" }, q(), retailer);
    for (const p of trade.items) if (p.kind === "BUYABLE") expect(p.variants.every((v) => v.price.isTradePrice)).toBe(true);
  });

  it("returns nothing for an unknown brand without throwing", async () => {
    const r = await listProducts({ kind: "brand", slug: "nope" }, q(), visitor);
    expect(r.total).toBe(0);
    expect(r.pageCount).toBe(1);
  });
});

describe("countOptionValues", () => {
  it("only counts combinations that exist", async () => {
    const { countOptionValues } = await import("@/server/services/catalog.service");
    const base = { mrpPaise: null, customerPricePaise: 100, retailerPricePaise: 90, costPricePaise: 80, stockOnHand: 5, lowStockLevel: 1, active: true };
    const row = {
      id: "p1",
      kind: "BUYABLE",
      variants: [
        { ...base, id: "a", sku: "A", label: "Red S", options: { Colour: "Red", Size: "S" } },
        { ...base, id: "b", sku: "B", label: "Blue L", options: { Colour: "Blue", Size: "L" } },
      ],
    } as unknown as Parameters<typeof countOptionValues>[0][number];
    expect([...countOptionValues([row], "Size", { Colour: ["Red"] }).keys()]).toEqual(["S"]);
    expect([...countOptionValues([row], "Size", {}).keys()].sort()).toEqual(["L", "S"]);
  });
});
