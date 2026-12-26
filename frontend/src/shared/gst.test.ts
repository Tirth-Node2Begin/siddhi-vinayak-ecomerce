import { describe, expect, it } from "vitest";

import { exFromIncl, inclGst, roundHalfUp } from "@/shared/gst";

describe("roundHalfUp", () => {
  it("rounds .5 up and below .5 down", () => {
    expect(roundHalfUp(10.5)).toBe(11);
    expect(roundHalfUp(10.49)).toBe(10);
    expect(roundHalfUp(0)).toBe(0);
  });
});

describe("inclGst", () => {
  it.each([
    [100000, 1800, 118000],
    [100000, 500, 105000],
    [100000, 0, 100000],
    [100000, 4000, 140000],
    [411017, 1800, 485000],
    [1, 1800, 1], // 0.18 paise rounds down
    [3, 1800, 4], // 0.54 paise rounds up
  ])("ex %i at %i bp → %i", (ex, rate, incl) => {
    expect(inclGst(ex, rate)).toBe(incl);
  });
});

describe("exFromIncl", () => {
  it("finds the exact GST-exclusive price when one exists", () => {
    expect(exFromIncl(485000, 1800)).toEqual({ exPaise: 411017, exact: true });
    expect(exFromIncl(118000, 1800)).toEqual({ exPaise: 100000, exact: true });
  });

  it("flags figures that no whole-paise price can produce", () => {
    const r = exFromIncl(790000, 1800);
    expect(r.exact).toBe(false);
    expect(Math.abs(inclGst(r.exPaise, 1800) - 790000)).toBeLessThanOrEqual(1);
  });

  it("round-trips every exact result", () => {
    for (let incl = 100; incl < 50000; incl += 37) {
      const r = exFromIncl(incl, 1800);
      if (r.exact) expect(inclGst(r.exPaise, 1800)).toBe(incl);
    }
  });
});
