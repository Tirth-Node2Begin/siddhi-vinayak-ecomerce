import { expect, test } from "vitest";
import { exFromIncl, inclGst, isValidGstin } from "@/shared/gst";
import { DEFAULT_ROLES, PERMISSIONS } from "@/shared/permissions";
import { priceErrors } from "@/shared/pricing";
import * as rules from "@/shared/schemas/common";
import { accountNumber, ifsc, invoicePrefix, pincodePrefix } from "@/shared/schemas/settings";
import fields from "../../shared-tests/fields.json";
import gstins from "../../shared-tests/gstin.json";
import access from "../../shared-tests/permissions.json";
import money from "../../shared-tests/prices.json";

// The same examples run against PHP in backend/tests/Unit/
const schemas = { ...rules, state: rules.stateCode, ifsc, accountNumber, invoicePrefix, pincodePrefix };

test.each(Object.entries(fields))("%s", (field, examples) => {
  for (const [typed, stored] of examples) {
    const result = schemas[field as keyof typeof fields].safeParse(typed);
    expect(result.success ? result.data : null, JSON.stringify(typed)).toBe(stored);
  }
});

test("GSTIN check digit and state code", () => {
  for (const { value, valid, why } of gstins.gstin) expect(isValidGstin(value), `${value}: ${why}`).toBe(valid);
});

test("permissions and starting roles are the ones in PHP", () => {
  expect(PERMISSIONS).toEqual(access.permissions);
  expect(DEFAULT_ROLES).toEqual(access.roles);
});

test("prices of a variant", () => {
  for (const { wrong, ...prices } of money.prices) {
    expect(Object.keys(priceErrors(prices)).sort(), JSON.stringify(prices)).toEqual([...wrong].sort());
  }
});

test("prices typed with GST", () => {
  for (const { why, inclPaise, gstRateBp, exPaise, paidPaise } of money.gst) {
    const typed = exFromIncl(inclPaise, gstRateBp);
    expect(typed, why).toEqual({ exPaise, exact: paidPaise === inclPaise });
    expect(inclGst(typed.exPaise, gstRateBp), why).toBe(paidPaise);
  }
});
