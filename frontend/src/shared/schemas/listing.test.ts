import { describe, expect, it } from "vitest";

import { hasActiveFilters, listingChange, parseListingQuery, toSearchString } from "@/shared/schemas/listing";

describe("parseListingQuery", () => {
  it("reads every filter from the URL", () => {
    const q = parseListingQuery({
      cat: ["street-lights", "flood-lights"],
      brand: "philips",
      "opt.Wattage": ["70 W", "100 W"],
      min: "1000",
      max: "5000",
      sort: "price-asc",
      page: "2",
      view: "list",
    });
    expect(q).toEqual({
      cats: ["street-lights", "flood-lights"],
      brands: ["philips"],
      opts: { Wattage: ["70 W", "100 W"] },
      min: 1000,
      max: 5000,
      sort: "price-asc",
      page: 2,
      view: "list",
    });
  });

  it("drops anything malformed instead of throwing", () => {
    const q = parseListingQuery({
      cat: ["../etc", "Street Lights", "ok-slug"],
      brand: "<script>",
      "opt.<b>": "x",
      "opt.Wattage": ["", "x".repeat(41)],
      min: "-5",
      max: "1e9",
      sort: "drop table",
      page: "0",
      view: "tiles",
    });
    expect(q).toEqual({ cats: ["ok-slug"], brands: [], opts: {}, min: undefined, max: undefined, sort: "relevance", page: 1, view: undefined });
  });

  it("swaps a reversed price range and caps list sizes", () => {
    const q = parseListingQuery({ min: "900", max: "100", brand: Array.from({ length: 50 }, (_, i) => `b${i}`) });
    expect([q.min, q.max]).toEqual([100, 900]);
    expect(q.brands).toHaveLength(20);
  });

  it("limits how many spec filters are read", () => {
    const params: Record<string, string> = {};
    for (let i = 0; i < 20; i++) params[`opt.Spec${String.fromCharCode(65 + i)}`] = "x";
    expect(Object.keys(parseListingQuery(params).opts)).toHaveLength(8);
  });
});

describe("URL round trip", () => {
  it("serialises back to the same query and resets the page on filter changes", () => {
    const q = parseListingQuery({ brand: "philips", "opt.Wattage": "100 W", page: "3", sort: "newest" });
    expect(parseListingQuery(Object.fromEntries(new URLSearchParams(toSearchString(q).slice(1))))).toEqual(q);
    const next = listingChange.toggleBrand(q, "agni");
    expect(next.page).toBe(1);
    expect(next.brands).toEqual(["philips", "agni"]);
    expect(listingChange.toggleOpt(q, "Wattage", "100 W").opts).toEqual({});
    expect(hasActiveFilters(listingChange.clearAll(q))).toBe(false);
    expect(toSearchString(parseListingQuery({}))).toBe("");
  });
});

describe("parser limits", () => {
  it("ignores values beyond the raw cap before doing any work", () => {
    const huge = Array.from({ length: 100_000 }, (_, i) => `b${i}`);
    const t = performance.now();
    const q = parseListingQuery({ brand: huge, cat: huge });
    expect(performance.now() - t).toBeLessThan(50);
    expect(q.brands).toHaveLength(20);
  });
});
