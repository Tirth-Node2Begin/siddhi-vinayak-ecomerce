import { describe, expect, it } from "vitest";

import type { Viewer } from "@/server/auth/viewer";
import { toViewerProduct } from "@/server/dto/viewer-product";
import { previewCart } from "@/server/services/cart.service";
import { getHomeBestsellers } from "@/server/services/catalog.service";
import { sampleCatalogue } from "@/server/catalog/catalogue";
import { PRODUCTS } from "@/server/catalog/sample-data";
import { inclGst } from "@/shared/gst";

const visitor: Viewer = { kind: "VISITOR", buyerType: "CUSTOMER" };
const retailer: Viewer = { kind: "USER", userId: "u1", buyerType: "RETAILER", name: "Shop" };
const pricing = { customerDisplay: "INCL_GST", retailerDisplay: "PLUS_GST" } as const;

const allRetailerPrices = PRODUCTS.flatMap((p) => (p.kind === "BUYABLE" ? p.variants : [])).flatMap((v) => [
  v.retailerPricePaise,
  inclGst(v.retailerPricePaise!, 1800),
  v.costPricePaise,
]);

describe("price safety (info.md §12 flow 4)", () => {
  it("never sends retailer or cost prices to a visitor", async () => {
    const json = JSON.stringify(await getHomeBestsellers(visitor));
    expect(json).not.toMatch(/retailerPrice|costPrice|customerPrice/);
    const amounts = [...json.matchAll(/"(?:amountPaise|mrpPaise)":(\d+)/g)].map((m) => Number(m[1]));
    for (const n of amounts) expect(allRetailerPrices).not.toContain(n);
  });

  it("gives a visitor the GST-inclusive customer price with the MRP", () => {
    const row = PRODUCTS.find((p) => p.id === "p_raw_crs70")!;
    const p = toViewerProduct(row, visitor, pricing, sampleCatalogue);
    if (p.kind !== "BUYABLE") throw new Error("expected buyable");
    expect(p.variants[0].price).toEqual({
      amountPaise: 485000,
      displayMode: "INCL_GST",
      gstRateBp: 1800,
      mrpPaise: 620000,
      unitLabel: "per piece",
      isTradePrice: false,
    });
    expect(p.variants[0].price.retailComparePaise).toBeUndefined();
  });

  it("gives an approved retailer only the trade price, plus GST", () => {
    const row = PRODUCTS.find((p) => p.id === "p_raw_crs70")!;
    if (row.kind !== "BUYABLE") throw new Error("expected buyable");
    const p = toViewerProduct(row, retailer, pricing, sampleCatalogue);
    if (p.kind !== "BUYABLE") throw new Error("expected buyable");
    const price = p.variants[0].price;
    expect(price.isTradePrice).toBe(true);
    expect(price.displayMode).toBe("PLUS_GST");
    expect(price.amountPaise).toBe(row.variants[0].retailerPricePaise);
    expect(price.retailComparePaise).toBe(485000);
    expect(price.mrpPaise).toBeUndefined();
  });

  it("reports stock states without exact counts unless stock is low", () => {
    const row = PRODUCTS.find((p) => p.id === "p_finolex_frlsh")!;
    const p = toViewerProduct(row, visitor, pricing, sampleCatalogue);
    if (p.kind !== "BUYABLE") throw new Error("expected buyable");
    expect(p.variants.find((v) => v.label === "Yellow")!.stock).toEqual({ state: "OUT_OF_STOCK" });
    expect(p.variants.find((v) => v.label === "Red")!.stock).toEqual({ state: "IN_STOCK" });
  });
});

describe("previewCart", () => {
  it("prices lines on the server, merges repeats and caps to stock", async () => {
    const cart = await previewCart(
      [
        { variantId: "v_crs70_70w", quantity: 2 },
        { variantId: "v_crs70_70w", quantity: 4 },
        { variantId: "v_frlsh_yellow", quantity: 1 },
        { variantId: "nope", quantity: 1 },
      ],
      visitor,
    );
    expect(cart.unavailable).toEqual(["nope"]);
    const street = cart.lines.find((l) => l.variantId === "v_crs70_70w")!;
    expect(street.quantity).toBe(3);
    expect(street.notice).toEqual({ code: "ONLY_N_LEFT", available: 3 });
    expect(street.lineTotalPaise).toBe(3 * 485000);
    const yellow = cart.lines.find((l) => l.variantId === "v_frlsh_yellow")!;
    expect(yellow.notice).toEqual({ code: "OUT_OF_STOCK" });
    expect(yellow.lineTotalPaise).toBe(0);
    expect(cart.subtotalPaise).toBe(3 * 485000);
    expect(JSON.stringify(cart)).not.toMatch(/retailerPrice|costPrice/);
  });

  it("works GST out on the whole line, not on a rounded unit price", async () => {
    const row = PRODUCTS.find((p) => p.id === "p_polycab_multicore")!;
    if (row.kind !== "BUYABLE") throw new Error("expected buyable");
    const ex = row.variants[0].customerPricePaise;
    const cart = await previewCart([{ variantId: "v_mc_2_5", quantity: 900 }], visitor);
    expect(cart.lines[0].unitPrice.amountPaise).toBe(6800);
    expect(cart.lines[0].lineTotalPaise).toBe(inclGst(ex * 900, 1800));
    expect(cart.lines[0].lineTotalPaise).not.toBe(6800 * 900);
  });

  it("refuses to sell quote-only products from the cart", async () => {
    const cart = await previewCart([{ variantId: "p_sv_panels", quantity: 1 }], visitor);
    expect(cart.lines).toHaveLength(0);
    expect(cart.unavailable).toEqual(["p_sv_panels"]);
  });
});
