import { expect, test } from "vitest";
import {
  daysAgo,
  formatAgo,
  formatDate,
  formatDateInSentence,
  formatDateTime,
  formatDaysAgo,
  formatMoney,
  formatMoneyShort,
  formatPhone,
  formatQuantity,
  formatRupees,
} from "@/lib/format";

test("money in tables: Indian grouping, always 2 decimals", () => {
  expect(formatMoney(12345650)).toBe("₹1,23,456.50");
  expect(formatMoney(1)).toBe("₹0.01");
  expect(formatMoney(123456789012)).toBe("₹1,23,45,67,890.12");
  expect(formatMoney(-12345650)).toBe("-₹1,23,456.50");
  expect(formatMoney(-0)).toBe("₹0.00");
});

test("money on cards: whole rupees", () => {
  expect(formatRupees(48230000)).toBe("₹4,82,300");
  expect(formatRupees(48230050)).toBe("₹4,82,301");
  expect(formatRupees(-20)).toBe("₹0");
});

test("money on chart axes: K, L and Cr", () => {
  const short = (rupees: number) => formatMoneyShort(rupees * 100);
  expect(["₹0", "₹999", "₹50K", "₹1.2L", "₹3.5Cr"]).toEqual([0, 999, 50_000, 1_20_000, 3_50_00_000].map(short));
  // on either side of a lakh and a crore
  expect(short(99_900)).toBe("₹99.9K");
  expect(short(99_960)).toBe("₹1L");
  expect(short(1_00_000)).toBe("₹1L");
  expect(short(99_96_000)).toBe("₹1Cr");
  expect(short(125_00_00_000)).toBe("₹125Cr");
  expect(short(-1_20_000)).toBe("-₹1.2L");
});

test("quantity always has its unit", () => {
  expect(formatQuantity(12, "COIL")).toBe("12 coils");
  expect(formatQuantity(1, "SET")).toBe("1 set");
  expect(formatQuantity(-1, "PIECE")).toBe("-1 piece");
  expect(formatQuantity(0, "PIECE")).toBe("0 pieces");
  expect(formatQuantity(123456, "METRE")).toBe("1,23,456 metres");
});

test("phone", () => {
  expect(formatPhone("+919998320254")).toBe("+91 99983 20254");
});

test("dates are IST", () => {
  expect(formatDateTime("2026-12-24T10:12:00.000Z")).toBe("24-12-2026 15:42");
  expect(formatDateInSentence("2026-12-24T10:12:00.000Z")).toBe("24 Dec 2026, 3:42 pm");
  expect(formatDate("2026-12-24T10:12:00.000Z")).toBe("24-12-2026");
});

test("midnight IST is 18:30 UTC of the day before", () => {
  expect(formatDateTime("2026-12-23T18:29:59.999Z")).toBe("23-12-2026 23:59");
  expect(formatDateTime("2026-12-23T18:30:00.000Z")).toBe("24-12-2026 00:00");
  expect(formatDate("2026-12-31T18:30:00.000Z")).toBe("01-01-2027");
  expect(formatDateInSentence("2026-12-23T18:30:00.000Z")).toBe("24 Dec 2026, 12:00 am");
});

test("a date without a time stays that day and gets no time", () => {
  expect(formatDate("2026-12-24")).toBe("24-12-2026");
  expect(formatDateInSentence("2026-12-24")).toBe("24 Dec 2026");
});

test("how long ago", () => {
  const now = Date.parse("2026-12-26T04:30:00Z"); // 10:00 IST
  const ago = (iso: string) => formatAgo(iso, now);
  expect(ago("2026-12-26T04:29:01Z")).toBe("just now");
  expect(ago("2026-12-26T04:31:00Z")).toBe("just now"); // the server's clock is ahead
  expect(ago("2026-12-26T04:25:00Z")).toBe("5 min ago");
  expect(ago("2026-12-26T03:30:01Z")).toBe("59 min ago");
  expect(ago("2026-12-26T03:30:00Z")).toBe("1 hr ago");
  expect(ago("2026-12-25T18:30:00Z")).toBe("10 hr ago"); // midnight IST, still today
  expect(ago("2026-12-25T18:29:00Z")).toBe("yesterday");
  expect(ago("2026-12-23T05:00:00Z")).toBe("3 days ago");
});

test("days ago follow the IST calendar", () => {
  const justAfterMidnight = Date.parse("2026-12-25T18:31:00Z"); // 26 Dec, 00:01 IST
  expect(daysAgo("2026-12-25T18:29:00Z", justAfterMidnight)).toBe(1);
  expect(formatDaysAgo("2026-12-25T18:30:30Z", justAfterMidnight)).toBe("today");
  expect(formatDaysAgo("2026-12-25T18:29:00Z", justAfterMidnight)).toBe("yesterday");
  expect(formatDaysAgo("2026-12-23T10:00:00Z", justAfterMidnight)).toBe("3 days ago");
});
