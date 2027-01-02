import "server-only";

import { cache } from "react";

import type { Catalogue, Category, HeroPick, Option, Product, ProductPage, Unit, Variant } from "@/data/store";

import { API } from "./api";

const NO_PHOTO = "/images/no-photo.svg";

/** What GET /store/catalogue answers: backend/src/Services/StoreCatalogue.php. */
type Raw = {
  categories: { slug: string; name: string; blurb: string; parentSlug: string | null; storageKey: string | null }[];
  brands: { slug: string; name: string }[];
  products: {
    id: string;
    name: string;
    slug: string;
    modelNumber: string | null;
    shortDescription: string | null;
    description: string | null;
    unit: Unit;
    gstRateBp: number;
    sellingMode: "BUY_ONLINE" | "REQUEST_QUOTE";
    leadTime: string | null;
    publishedAt: string;
    /** 1 or 0, as MySQL keeps it. */
    isFeatured: number;
    brandSlug: string | null;
    categorySlug: string;
    datasheet: string | null;
    variants: { id: string; sku: string; label: string; options: Record<string, string>; mrpPaise: number | null; customerPricePaise: number | null; stockOnHand: number; lowStockLevel: number }[];
    gallery: { src: string; alt: string | null }[];
    specs: { name: string; value: string }[];
  }[];
  hero: HeroPick | null;
  customerDisplay: "INCL_GST" | "EXCL_GST";
  company: { name: string; phone: string; email: string; address: string };
};

const COLOURS: Record<string, string> = { red: "#C8102E", black: "#1C1C1C", blue: "#1D4F91", yellow: "#E8B500", green: "#1F8A4C", white: "#F2F2F2", grey: "#8A8D91", gray: "#8A8D91", brown: "#6B4226", orange: "#E87722" };

/**
 * How many metres are on one coil, from an option such as "Coil length: 90 m". Without a length it is the only value in
 * metres there is. With two of them ("Width: 2 m") nobody can tell, and the page shows no total.
 */
const metres = (options: Record<string, string>) => {
  const all = Object.entries(options);
  const named = all.filter(([name]) => /length/i.test(name));
  const found = (named.length ? named : all).map(([, value]) => Number(/^(\d+(?:\.\d+)?) ?m$/i.exec(value)?.[1])).filter(Boolean);
  return found.length === 1 ? found[0] : undefined;
};

/**
 * The choices, in the order of the CRM's variants. When the options don't tell every variant apart
 * (a value missing, or two variants with the same ones), the buyer picks by the variant's label instead.
 */
function choices(variants: Variant[]): { options: Option[]; variants: Variant[] } {
  if (variants.length < 2) return { options: [], variants };
  const names = [...new Set(variants.flatMap((v) => Object.keys(v.options)))];
  const clear = names.length > 0 && variants.every((v) => names.every((n) => v.options[n])) && new Set(variants.map((v) => JSON.stringify(names.map((n) => v.options[n])))).size === variants.length;
  if (!clear) {
    const labelled = variants.map((v, i) => ({ ...v, options: { Option: variants.some((x) => x !== v && x.label === v.label) ? `${v.label} (${v.sku || i + 1})` : v.label } }));
    return { options: [{ name: "Option", values: labelled.map((v) => v.options.Option) }], variants: labelled };
  }
  const options = names.map((name): Option => {
    const values = [...new Set(variants.map((v) => v.options[name]!))];
    const swatches = values.map((v) => COLOURS[v.toLowerCase()]);
    return /colou?r$/i.test(name) && swatches.every((s) => s !== undefined) ? { name, values, swatches } : { name, values };
  });
  return { options, variants };
}

function toProduct(p: Raw["products"][number], raw: Raw, top: (slug: string) => string): { product: Product; page: Omit<ProductPage, keyof Product> } {
  const inclusive = raw.customerDisplay === "INCL_GST";
  // The CRM keeps prices in paise without GST. Rounded as backend/src/Support/Gst.php does.
  const rupees = (paise: number | null) => (paise === null ? undefined : (inclusive ? paise + Math.round((paise * p.gstRateBp) / 10_000) : paise) / 100);
  const { options, variants } = choices(
    p.variants.map((v) => ({ id: v.id, sku: v.sku, label: v.label, options: v.options, price: rupees(v.customerPricePaise), mrp: rupees(v.mrpPaise), stock: v.stockOnHand, low: v.lowStockLevel, metres: p.unit === "COIL" ? metres(v.options) : undefined })),
  );
  const category = raw.categories.find((c) => c.slug === p.categorySlug)?.name ?? "";
  const gallery = p.gallery.map((g) => ({ src: g.src, alt: g.alt || p.name }));
  const text = p.shortDescription ?? "";
  const about = (p.description ?? "").split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  const product: Product = {
    id: p.slug,
    uuid: p.id,
    category: top(p.categorySlug),
    brand: raw.brands.find((b) => b.slug === p.brandSlug)?.name,
    name: p.name,
    model: p.modelNumber ?? undefined,
    line: p.specs.slice(0, 2).map((s) => s.value).join(", ") || category,
    text,
    image: gallery[0]?.src ?? NO_PHOTO,
    unit: p.unit,
    quote: p.sellingMode === "REQUEST_QUOTE",
    leadTime: p.leadTime ?? undefined,
    tax: inclusive ? "Incl. GST" : `Plus ${p.gstRateBp / 100}% GST`,
    publishedAt: p.publishedAt,
    featured: Boolean(p.isFeatured),
    options,
    variants,
    specs: p.specs.map((s) => [s.name, s.value]),
  };
  const page = {
    about: about.length ? about : [text].filter(Boolean),
    gallery: gallery.length ? gallery : [{ src: NO_PHOTO, alt: p.name }],
    datasheet: p.datasheet ?? undefined,
  };
  return { product, page };
}

/** The latest answer, for every visitor of the next two seconds. The API counts this server as one caller, and many visits at once would reach its limit. */
let latest: { until: number; raw: Promise<Raw> } | undefined;

function read(): Promise<Raw> {
  if (!latest || latest.until < Date.now()) {
    const fresh = { until: Date.now() + 2000, raw: ask() };
    latest = fresh;
    // A failure isn't kept: the next visit asks again.
    fresh.raw.catch(() => latest === fresh && (latest = undefined));
  }
  return latest.raw;
}

async function ask(): Promise<Raw> {
  const response = await fetch(`${API}/api/v1/store/catalogue`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`The catalogue answered ${response.status}.`);
  return response.json();
}

/** A change in the CRM shows on the next page load, two seconds later at most. Throws when the API can't answer. */
const load = cache(async () => {
  const raw = await read();

  const parents = new Map(raw.categories.map((c) => [c.slug, c.parentSlug]));
  const top = (slug: string): string => {
    const parent = parents.get(slug);
    return parent ? top(parent) : slug;
  };
  const shelves = raw.categories.filter((c) => !c.parentSlug).map((c) => c.slug);
  const pages = raw.products.map((p) => toProduct(p, raw, top)).sort((a, b) => shelves.indexOf(a.product.category) - shelves.indexOf(b.product.category));

  const used = new Set(raw.products.map((p) => p.categorySlug));
  const categories = raw.categories.flatMap((c): Category[] => {
    const first = !c.parentSlug && pages.find((p) => p.product.category === c.slug);
    if (!first) return [];
    const inside = raw.categories.filter((x) => x.slug !== c.slug && used.has(x.slug) && top(x.slug) === c.slug).map((x) => x.name);
    return [{ slug: c.slug, name: c.name, blurb: c.blurb || inside.join(", "), image: c.storageKey ? `/media/${c.storageKey}` : first.product.image }];
  });

  return { pages, categories, hero: raw.hero, company: { ...raw.company, phone: raw.company.phone.replace(/^\+91(\d{5})(\d{5})$/, "+91 $1 $2") } };
});

export const getCatalogue = cache(async (): Promise<Catalogue> => {
  const { pages, ...rest } = await load();
  return {
    ...rest,
    products: pages.map((p) => p.product),
  };
});
export async function getProduct(slug: string): Promise<ProductPage | undefined> {
  const found = (await load()).pages.find((p) => p.product.id === slug);
  return found && { ...found.product, ...found.page };
}
