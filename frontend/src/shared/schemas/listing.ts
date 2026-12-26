/**
 * Listing filters live in the URL (frontend.md §6.2) so lists can be shared
 * and survive a refresh. Parsing never throws: anything malformed is dropped.
 *
 *   ?cat=street-lights&brand=philips&opt.Wattage=70%20W&min=1000&max=5000
 *   &sort=price-asc&page=2&view=list
 */

export const LISTING_SORTS = ["relevance", "price-asc", "price-desc", "newest"] as const;
export type ListingSort = (typeof LISTING_SORTS)[number];
export type ListingView = "grid" | "list";

export type ListingQuery = {
  cats: string[];
  brands: string[];
  /** Spec filters: OR within one option, AND across options. */
  opts: Record<string, string[]>;
  /** Rupees, as typed by the buyer (display price). */
  min?: number;
  max?: number;
  sort: ListingSort;
  page: number;
  view?: ListingView;
};

export const PAGE_SIZE = 12;
const SLUG = /^[a-z0-9-]{1,60}$/;
const OPTION_NAME = /^[A-Za-z][A-Za-z ]{0,29}$/;
const MAX_VALUES = 20;
const MAX_OPTIONS = 8;
const MAX_RUPEES = 10_000_000;

type RawParams = Record<string, string | string[] | undefined>;

/** Raw values read per parameter; anything beyond is ignored before any other work. */
const MAX_RAW_VALUES = 50;
const MAX_PARAM_KEYS = 64;

const list = (v: string | string[] | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v.slice(0, MAX_RAW_VALUES) : [v];

function uniq(values: string[], ok: (v: string) => boolean): string[] {
  return [...new Set(values.map((v) => v.trim()).filter(ok))].slice(0, MAX_VALUES);
}

function rupees(v: string | string[] | undefined): number | undefined {
  const raw = list(v)[0];
  if (raw === undefined || !/^\d{1,8}$/.test(raw.trim())) return undefined;
  const n = Number(raw);
  return n <= MAX_RUPEES ? n : undefined;
}

export function parseListingQuery(params: RawParams): ListingQuery {
  const opts: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(params).slice(0, MAX_PARAM_KEYS)) {
    if (!key.startsWith("opt.")) continue;
    const name = key.slice(4);
    if (!OPTION_NAME.test(name) || Object.keys(opts).length >= MAX_OPTIONS) continue;
    const values = uniq(list(value), (v) => v.length > 0 && v.length <= 40);
    if (values.length) opts[name] = values;
  }

  let min = rupees(params.min);
  let max = rupees(params.max);
  if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];

  const sortRaw = list(params.sort)[0];
  const sort = (LISTING_SORTS as readonly string[]).includes(sortRaw ?? "") ? (sortRaw as ListingSort) : "relevance";
  const pageRaw = Number(list(params.page)[0]);
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 && pageRaw <= 500 ? pageRaw : 1;
  const viewRaw = list(params.view)[0];

  return {
    cats: uniq(list(params.cat), (v) => SLUG.test(v)),
    brands: uniq(list(params.brand), (v) => SLUG.test(v)),
    opts,
    min,
    max,
    sort,
    page,
    view: viewRaw === "list" || viewRaw === "grid" ? viewRaw : undefined,
  };
}

/** Serialises a query back to a URL search string ("" when empty). */
export function toSearchString(q: ListingQuery): string {
  const sp = new URLSearchParams();
  q.cats.forEach((c) => sp.append("cat", c));
  q.brands.forEach((b) => sp.append("brand", b));
  for (const [name, values] of Object.entries(q.opts)) values.forEach((v) => sp.append(`opt.${name}`, v));
  if (q.min !== undefined) sp.set("min", String(q.min));
  if (q.max !== undefined) sp.set("max", String(q.max));
  if (q.sort !== "relevance") sp.set("sort", q.sort);
  if (q.page > 1) sp.set("page", String(q.page));
  if (q.view) sp.set("view", q.view);
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function hasActiveFilters(q: ListingQuery): boolean {
  return q.cats.length > 0 || q.brands.length > 0 || Object.keys(q.opts).length > 0 || q.min !== undefined || q.max !== undefined;
}

const toggle = (values: string[], v: string) => (values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);

/** Query changes used by filter links. Every filter change goes back to page 1. */
export const listingChange = {
  toggleCat: (q: ListingQuery, slug: string): ListingQuery => ({ ...q, cats: toggle(q.cats, slug), page: 1 }),
  toggleBrand: (q: ListingQuery, slug: string): ListingQuery => ({ ...q, brands: toggle(q.brands, slug), page: 1 }),
  toggleOpt: (q: ListingQuery, name: string, value: string): ListingQuery => {
    const next = toggle(q.opts[name] ?? [], value);
    const opts = { ...q.opts };
    if (next.length) opts[name] = next;
    else delete opts[name];
    return { ...q, opts, page: 1 };
  },
  clearPrice: (q: ListingQuery): ListingQuery => ({ ...q, min: undefined, max: undefined, page: 1 }),
  clearAll: (q: ListingQuery): ListingQuery => ({ ...q, cats: [], brands: [], opts: {}, min: undefined, max: undefined, page: 1 }),
  page: (q: ListingQuery, page: number): ListingQuery => ({ ...q, page }),
  view: (q: ListingQuery, view: ListingView): ListingQuery => ({ ...q, view }),
};
