import type { ApiError } from "@/lib/api-client";
import type { Category, CategoryFields, Subcategory } from "@/lib/crm-api";

export type TreeFilter = {
  q: string;
  level: "top" | "sub" | null;
  /** ID of a top-level category: its subcategories */
  parent: string | null;
  status: "active" | "inactive" | null;
};

/** A top-level category with those of its subcategories that match. It is there for them when it doesn't match itself. */
export type Family = { category: Category; matches: boolean; children: Subcategory[] };

export type CategoryRow = {
  id: string;
  category: Subcategory;
  /** Of a subcategory */
  parent?: Category;
  /** Subcategories in the list below it */
  shown: number;
  /** Only there because of its subcategories */
  context: boolean;
  open: boolean;
};

/** Everything below an inactive category is off too. */
export const isActive = (category: Subcategory, parent?: Category) => category.isActive && (parent?.isActive ?? true);

/** The families with a match, in the order of the server. */
export function findFamilies(categories: Category[], { q, level, parent, status }: TreeFilter): Family[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (category: Subcategory, root?: Category) =>
    words.every((word) => category.name.toLowerCase().includes(word) || category.slug.includes(word)) &&
    (!level || level === (root ? "sub" : "top")) &&
    (!parent || parent === root?.id) &&
    (!status || (status === "active") === isActive(category, root));
  return categories
    .map((category) => ({
      category,
      matches: matches(category),
      children: category.children.filter((child) => matches(child, category)),
    }))
    .filter((family) => family.matches || family.children.length > 0);
}

export const countMatches = (families: Family[]) =>
  families.reduce((sum, { matches, children }) => sum + Number(matches) + children.length, 0);

/** One page of families as rows, each parent with its subcategories right below it. */
export const toRows = (families: Family[], page: number, pageSize: number, isClosed: (id: string) => boolean) =>
  families.slice((page - 1) * pageSize, page * pageSize).flatMap(({ category, matches, children }): CategoryRow[] => {
    const open = !isClosed(category.id);
    return [
      { id: category.id, category, shown: children.length, context: !matches, open },
      ...(open ? children : []).map((child) => ({
        id: child.id,
        category: child,
        parent: category,
        shown: 0,
        context: false,
        open: false,
      })),
    ];
  });

export type Blocking = NonNullable<ApiError["blocking"]>;

/** What stands in the way of deleting it, counted like the server does: only products that are directly in it. */
export function blockingOf(category: Category | Subcategory): Blocking {
  const children = "children" in category ? category.children : [];
  const direct = (key: "productCount" | "archivedCount") =>
    children.reduce((rest, child) => rest - child[key], category[key]);
  return { products: direct("productCount"), archivedProducts: direct("archivedCount"), children: children.length };
}

/** The saved category as the fields of the API */
export const fieldsOf = (category: Subcategory): CategoryFields => ({
  name: category.name,
  slug: category.slug,
  parentId: category.parentId,
  description: category.description,
  imageUploadId: category.image?.uploadId ?? null,
  sortOrder: category.sortOrder,
});

export const changedFields = (before: CategoryFields, after: CategoryFields) =>
  Object.fromEntries(
    Object.entries(after).filter(([key, value]) => value !== before[key as keyof CategoryFields]),
  ) as Partial<CategoryFields>;
