import "server-only";

import type {
  BrandSummary,
  CategoryNode,
  FacetValue,
  ListingResult,
  ViewerProduct,
  ViewerProductDetail,
} from "@/shared/types/catalog";
import { PAGE_SIZE, type ListingQuery } from "@/shared/schemas/listing";
import type { Viewer } from "@/server/auth/viewer";
import { getPublicSettings } from "@/server/services/settings.service";
import { toViewerProduct, toViewerProductDetail } from "@/server/dto/viewer-product";
import type { ProductRow } from "@/server/catalog/sample-data";
import { getCatalogue } from "@/server/catalog/catalogue";

function parentOf(categories: CategoryNode[], childSlug: string): CategoryNode | undefined {
  return categories.find((c) => c.children.some((ch) => ch.slug === childSlug));
}

export async function getCategoryTree(): Promise<CategoryNode[]> {
  return (await getCatalogue()).categories;
}

export type CategoryPage = {
  slug: string;
  name: string;
  blurb: string;
  /** Set for a sub-category. */
  parent?: { slug: string; name: string };
  /** Sub-categories of a top-level category (empty for sub-categories). */
  children: { slug: string; name: string; blurb: string }[];
};

export async function getCategory(slug: string): Promise<CategoryPage | null> {
  const { categories } = await getCatalogue();
  const top = categories.find((c) => c.slug === slug);
  if (top) return { slug: top.slug, name: top.name, blurb: top.blurb, children: top.children };
  const parent = parentOf(categories, slug);
  const child = parent?.children.find((c) => c.slug === slug);
  if (!parent || !child) return null;
  return { slug: child.slug, name: child.name, blurb: child.blurb, parent: { slug: parent.slug, name: parent.name }, children: [] };
}

export async function getAllCategorySlugs(): Promise<string[]> {
  return (await getCatalogue()).categories.flatMap((c) => [c.slug, ...c.children.map((ch) => ch.slug)]);
}

export async function getFeaturedBrands(): Promise<BrandSummary[]> {
  return (await getCatalogue()).brands.filter((b) => b.featured).map(({ slug, name }) => ({ slug, name }));
}

export async function getBrand(slug: string): Promise<(BrandSummary & { about?: string }) | null> {
  const b = (await getCatalogue()).brands.find((x) => x.slug === slug);
  return b ? { slug: b.slug, name: b.name, about: b.about } : null;
}

export async function getAllBrandSlugs(): Promise<string[]> {
  return (await getCatalogue()).brands.map((b) => b.slug);
}

export async function getAllProductSlugs(): Promise<string[]> {
  return (await getCatalogue()).products.map((p) => p.slug);
}

export async function isSampleCatalogue(): Promise<boolean> {
  return (await getCatalogue()).sample;
}

/** Products picked for the home page bestsellers, priced for this viewer. */
export async function getHomeBestsellers(viewer: Viewer): Promise<ViewerProduct[]> {
  const catalogue = await getCatalogue();
  const { pricing } = await getPublicSettings();
  return catalogue.products
    .filter((p) => p.homeRank !== undefined)
    .sort((a, b) => (a.homeRank ?? 0) - (b.homeRank ?? 0))
    .map((p) => toViewerProduct(p, viewer, pricing, catalogue));
}

/* ------------------------------------------------------------------ */
/* Listing (backend.md §7.15)                                          */
/* ------------------------------------------------------------------ */

export type ListingScope = { kind: "all" } | { kind: "category"; slug: string } | { kind: "brand"; slug: string };

type Candidate = {
  row: ProductRow;
  product: ViewerProduct;
  /** Lowest display price across buyable variants; null for quote-only items. */
  minPrice: number | null;
  /** Category slugs this product counts under (its own and its parent). */
  cats: string[];
};

/** Natural order for option values: "70 W" before "100 W", "4-way" before "12-way". */
function naturalCompare(a: string, b: string) {
  return a.localeCompare(b, "en", { numeric: true, sensitivity: "base" });
}

function inScope(row: ProductRow, scope: ListingScope, categories: CategoryNode[]): boolean {
  if (scope.kind === "all") return true;
  if (scope.kind === "brand") return row.brandSlug === scope.slug;
  return row.categorySlug === scope.slug || parentOf(categories, row.categorySlug)?.slug === scope.slug;
}

/**
 * Values of one spec across the given rows, counted once per product, using
 * only variants that also satisfy the other selected specs — so a count never
 * offers a combination that doesn't exist (e.g. Red only in S, Blue only in L).
 */
export function countOptionValues(rows: ProductRow[], name: string, opts: Record<string, string[]>): Map<string, number> {
  const others = Object.entries(opts).filter(([n]) => n !== name);
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.kind !== "BUYABLE") continue;
    const values = new Set(
      row.variants
        .filter((v) => v.active && v.options[name] && others.every(([n, vals]) => v.options[n] !== undefined && vals.includes(v.options[n])))
        .map((v) => v.options[name]),
    );
    values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1));
  }
  return counts;
}

function matchesOptions(row: ProductRow, opts: Record<string, string[]>): boolean {
  const names = Object.keys(opts);
  if (names.length === 0) return true;
  if (row.kind !== "BUYABLE") return false;
  // One variant has to satisfy every selected option.
  return row.variants.some((v) => v.active && names.every((n) => v.options[n] !== undefined && opts[n].includes(v.options[n])));
}

export async function listProducts(scope: ListingScope, query: ListingQuery, viewer: Viewer): Promise<ListingResult> {
  const { pricing } = await getPublicSettings();

  const catalogue = await getCatalogue();
  const candidates: Candidate[] = catalogue.products
    .filter((row) => inScope(row, scope, catalogue.categories))
    .map((row) => {
      const product = toViewerProduct(row, viewer, pricing, catalogue);
      let minPrice: number | null = null;
      if (product.kind === "BUYABLE" && product.variants.length) {
        minPrice = Math.min(...product.variants.map((v) => v.price.amountPaise));
        // In lists, cards open on the cheapest option (in stock if possible), so
        // the price shown is the one the list is sorted and filtered by.
        const order = product.variants
          .map((v, i) => ({ i, price: v.price.amountPaise, out: v.stock.state === "OUT_OF_STOCK" }))
          .sort((a, b) => Number(a.out) - Number(b.out) || a.price - b.price);
        product.defaultVariant = order[0].i;
      }
      const parent = parentOf(catalogue.categories, row.categorySlug);
      return { row, product, minPrice, cats: parent ? [row.categorySlug, parent.slug] : [row.categorySlug] };
    });

  const minPaise = query.min !== undefined ? query.min * 100 : undefined;
  const maxPaise = query.max !== undefined ? query.max * 100 : undefined;
  const predicates = {
    cat: (c: Candidate) => query.cats.length === 0 || c.cats.some((s) => query.cats.includes(s)),
    brand: (c: Candidate) => query.brands.length === 0 || query.brands.includes(c.row.brandSlug),
    price: (c: Candidate) =>
      (minPaise === undefined && maxPaise === undefined) ||
      (c.minPrice !== null && (minPaise === undefined || c.minPrice >= minPaise) && (maxPaise === undefined || c.minPrice <= maxPaise)),
  };
  const passes = (c: Candidate, skip: "cat" | "brand" | "price" | `opt:${string}` | null) =>
    (skip === "cat" || predicates.cat(c)) &&
    (skip === "brand" || predicates.brand(c)) &&
    (skip === "price" || predicates.price(c)) &&
    matchesOptions(
      c.row,
      Object.fromEntries(Object.entries(query.opts).filter(([n]) => skip !== `opt:${n}`)),
    );

  const matching = candidates.filter((c) => passes(c, null));

  /* Facets: each one ignores its own filter so buyers can widen a choice. */
  const categoryChoices: { slug: string; name: string }[] =
    scope.kind === "category"
      ? (catalogue.categories.find((c) => c.slug === scope.slug)?.children ?? [])
      : catalogue.categories.map((c) => ({ slug: c.slug, name: c.name }));
  const forCats = candidates.filter((c) => passes(c, "cat"));
  const categories: FacetValue[] = categoryChoices
    .map((ch) => ({
      value: ch.slug,
      label: ch.name,
      count: forCats.filter((c) => c.cats.includes(ch.slug)).length,
      selected: query.cats.includes(ch.slug),
    }))
    .filter((f) => f.count > 0 || f.selected);

  const forBrands = candidates.filter((c) => passes(c, "brand"));
  const brands: FacetValue[] = catalogue.brands.map((b) => ({
    value: b.slug,
    label: b.name,
    count: forBrands.filter((c) => c.row.brandSlug === b.slug).length,
    selected: query.brands.includes(b.slug),
  }))
    .filter((f) => f.count > 0 || f.selected)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  // Spec filters only make sense inside one category.
  const optionNames =
    scope.kind === "category"
      ? [...new Set(candidates.flatMap((c) => (c.row.kind === "BUYABLE" ? [c.row.optionName] : [])))]
      : Object.keys(query.opts);
  const options = optionNames
    .map((name) => {
      const pool = candidates.filter((c) => passes(c, `opt:${name}`));
      const counts = countOptionValues(
        pool.map((c) => c.row),
        name,
        query.opts,
      );
      const selected = query.opts[name] ?? [];
      selected.forEach((v) => counts.has(v) || counts.set(v, 0));
      const values: FacetValue[] = [...counts.entries()]
        .map(([value, count]) => ({ value, label: value, count, selected: selected.includes(value) }))
        .sort((a, b) => naturalCompare(a.value, b.value));
      return { name, values };
    })
    .filter((o) => o.values.length > 1 || o.values.some((v) => v.selected));

  const priced = candidates.filter((c) => passes(c, "price") && c.minPrice !== null).map((c) => c.minPrice as number);
  const price = priced.length ? { min: Math.min(...priced), max: Math.max(...priced) } : null;

  /* Sort */
  const byPrice = (dir: 1 | -1) => (a: Candidate, b: Candidate) => {
    if (a.minPrice === null) return b.minPrice === null ? 0 : 1; // quote-only items last
    if (b.minPrice === null) return -1;
    return (a.minPrice - b.minPrice) * dir;
  };
  const newest = (a: Candidate, b: Candidate) => b.row.publishedAt.localeCompare(a.row.publishedAt);
  const sorted = [...matching].sort(
    query.sort === "price-asc"
      ? byPrice(1)
      : query.sort === "price-desc"
        ? byPrice(-1)
        : query.sort === "newest"
          ? newest
          : (a, b) => (a.row.homeRank ?? 999) - (b.row.homeRank ?? 999) || newest(a, b),
  );

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(query.page, pageCount);

  return {
    items: sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((c) => c.product),
    total,
    page,
    pageSize: PAGE_SIZE,
    pageCount,
    facets: { categories, brands, options, price },
  };
}

/* ------------------------------------------------------------------ */
/* Product page                                                         */
/* ------------------------------------------------------------------ */

export async function getProductDetail(slug: string, viewer: Viewer): Promise<ViewerProductDetail | null> {
  const catalogue = await getCatalogue();
  const row = catalogue.products.find((p) => p.slug === slug);
  if (!row) return null;
  const { pricing } = await getPublicSettings();
  return toViewerProductDetail(row, viewer, pricing, catalogue);
}

/** Up to `limit` other products from the same sub-category, then the same top category. */
export async function getRelatedProducts(slug: string, viewer: Viewer, limit = 4): Promise<ViewerProduct[]> {
  const catalogue = await getCatalogue();
  const row = catalogue.products.find((p) => p.slug === slug);
  if (!row) return [];
  const { pricing } = await getPublicSettings();
  const parent = parentOf(catalogue.categories, row.categorySlug)?.slug;
  const others = catalogue.products.filter((p) => p.id !== row.id);
  const same = others.filter((p) => p.categorySlug === row.categorySlug);
  const near = others.filter((p) => p.categorySlug !== row.categorySlug && parentOf(catalogue.categories, p.categorySlug)?.slug === parent);
  return [...same, ...near].slice(0, limit).map((p) => toViewerProduct(p, viewer, pricing, catalogue));
}
