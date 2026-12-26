import { expect, test } from "vitest";
import { isValidGstin } from "@/shared/gst";
import { DEFAULT_ROLES, PERMISSIONS } from "@/shared/permissions";
import * as rules from "@/shared/schemas/common";
import fields from "../../shared-tests/fields.json";
import gstins from "../../shared-tests/gstin.json";
import access from "../../shared-tests/permissions.json";

// The same examples run against PHP in backend/tests/Unit/
const schemas = { ...rules, state: rules.stateCode };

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
