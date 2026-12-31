import { describe, expect, it } from "vitest";

import { formatMoney, formatPhone, percentOff } from "@/lib/store-format";

describe("formatMoney", () => {
  it("uses Indian grouping and hides .00 on store prices", () => {
    expect(formatMoney(485000)).toBe("₹4,850");
    expect(formatMoney(12345600)).toBe("₹1,23,456");
    expect(formatMoney(7599900)).toBe("₹75,999");
  });

  it("keeps paise when the amount is not whole rupees", () => {
    expect(formatMoney(790001)).toBe("₹7,900.01");
  });

  it("always shows two decimals in exact mode", () => {
    expect(formatMoney(485000, { exact: true })).toBe("₹4,850.00");
  });

  it("refuses non-integer paise", () => {
    expect(() => formatMoney(10.5)).toThrow(RangeError);
  });
});

describe("percentOff", () => {
  it("rounds down so we never over-promise", () => {
    expect(percentOff(485000, 620000)).toBe(21); // 21.77%
  });
  it("is 0 when the MRP is not higher", () => {
    expect(percentOff(500, 500)).toBe(0);
    expect(percentOff(600, 500)).toBe(0);
  });
});

describe("phone numbers", () => {
  it("formats Indian mobiles", () => {
    expect(formatPhone("+919998320254")).toBe("+91 99983 20254");
  });
});
