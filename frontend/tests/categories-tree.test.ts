import { expect, test } from "vitest";
import {
  blockingOf,
  changedFields,
  countMatches,
  fieldsOf,
  findFamilies,
  isActive,
  toRows,
  type TreeFilter,
} from "@/app/crm/(app)/categories/tree";
import type { Category } from "@/lib/crm-api";
import { category } from "./product-example";

const ALL: TreeFilter = { q: "", level: null, parent: null, status: null };
const TREE: Category[] = [
  { ...category("L", "Lighting"), children: [category("S", "Street lights", "L"), category("B", "Bulbs", "L")] },
  { ...category("O", "Old stock"), isActive: false, children: [category("F", "Flood lights", "O")] },
  { ...category("C", "Cables"), children: [] },
];
const found = (filter: Partial<TreeFilter>, tree = TREE) =>
  findFamilies(tree, { ...ALL, ...filter }).map((family) => [
    family.category.id + (family.matches ? "" : "*"),
    ...family.children.map(({ id }) => id),
  ]);

test("without a filter everything is there, in the order of the server", () => {
  expect(found({})).toEqual([["L", "S", "B"], ["O", "F"], ["C"]]);
  expect(countMatches(findFamilies(TREE, ALL))).toBe(6);
});

test("search: every word in the name or address; the parent stays without being counted", () => {
  expect(found({ q: " LIGHTS  street " })).toEqual([["L*", "S"]]);
  expect(found({ q: "flood-l" })).toEqual([["O*", "F"]]);
  expect(found({ q: "lighting" })).toEqual([["L"]]);
  expect(found({ q: "lighting cables" })).toEqual([]);
  expect(countMatches(findFamilies(TREE, { ...ALL, q: "lights" }))).toBe(2);
});

test("filters: level, parent and status, where an inactive parent switches its subcategories off", () => {
  expect(found({ level: "top" })).toEqual([["L"], ["O"], ["C"]]);
  expect(found({ level: "sub" })).toEqual([
    ["L*", "S", "B"],
    ["O*", "F"],
  ]);
  expect(found({ parent: "L" })).toEqual([["L*", "S", "B"]]);
  expect(found({ status: "inactive" })).toEqual([["O", "F"]]);
  expect(found({ status: "active", q: "lights" })).toEqual([["L*", "S"]]);
  expect(isActive(TREE[1].children[0], TREE[1])).toBe(false);
});

test("a page holds whole families, and a closed parent hides only its own subcategories", () => {
  const families = findFamilies(TREE, ALL);
  const ids = (page: number, closed = "") => toRows(families, page, 2, (id) => id === closed).map(({ id }) => id);
  expect(ids(1)).toEqual(["L", "S", "B", "O", "F"]);
  expect(ids(2)).toEqual(["C"]);
  expect(ids(3)).toEqual([]);
  expect(ids(1, "L")).toEqual(["L", "O", "F"]);
});

test("what blocks a deletion leaves out the products of the subcategories", () => {
  const parent: Category = {
    ...category("L", "Lighting"),
    productCount: 5,
    archivedCount: 2,
    children: [{ ...category("S", "Street lights", "L"), productCount: 3, archivedCount: 2 }],
  };
  expect(blockingOf(parent)).toEqual({ products: 2, archivedProducts: 0, children: 1 });
  expect(blockingOf(parent.children[0])).toEqual({ products: 3, archivedProducts: 2, children: 0 });
});

test("only changed fields are sent, also when one is cleared", () => {
  const before = fieldsOf({ ...category("S", "Street lights", "L"), image: { uploadId: "u1", url: "/media/a.webp" } });
  expect(changedFields(before, { ...before })).toEqual({});
  expect(changedFields(before, { ...before, imageUploadId: null, sortOrder: 3 })).toEqual({
    imageUploadId: null,
    sortOrder: 3,
  });
});
