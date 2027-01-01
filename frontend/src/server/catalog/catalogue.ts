import "server-only";

import { cache } from "react";
import { BRANDS, CATEGORIES, PRODUCTS, type ProductRow, type VariantRow } from "./sample-data";
import type { CategoryNode, Photo, ProductSpec } from "@/shared/types/catalog";
import type { PublicSettings } from "@/server/services/settings.service";

export type Catalogue = {
  categories: CategoryNode[];
  brands: typeof BRANDS;
  products: ProductRow[];
  customerDisplay: PublicSettings["pricing"]["customerDisplay"];
  sample: boolean;
};

export const sampleCatalogue: Catalogue = {
  categories: CATEGORIES,
  brands: BRANDS,
  products: PRODUCTS.filter((p) => p.published && (p.kind === "QUOTE" || p.variants.some((v) => v.active))),
  customerDisplay: "INCL_GST",
  sample: true,
};

type Category = { slug: string; name: string; blurb: string; parentSlug: string | null; storageKey: string | null };

type StoreProduct = Pick<
  ProductRow,
  "id" | "name" | "slug" | "unit" | "gstRateBp" | "publishedAt" | "brandSlug" | "categorySlug"
> & {
  modelNumber: string | null;
  shortDescription: string | null;
  description: string | null;
  isFeatured: boolean;
  sellingMode: "BUY_ONLINE" | "REQUEST_QUOTE";
  variants: Omit<VariantRow, "active" | "retailerPricePaise" | "costPricePaise">[];
  gallery: [Photo, ...Photo[]];
  specs: ProductSpec[];
};

type StoreResponse = {
  categories: Category[];
  brands: { slug: string; name: string }[];
  products: StoreProduct[];
  customerDisplay: Catalogue["customerDisplay"];
};

const units = { PIECE: "piece", METRE: "metre", COIL: "coil", SET: "set" };

function productRow(p: StoreProduct): ProductRow {
  const variants = p.variants.map((v) => ({ ...v, active: true }));
  const unitLabel = "per " + units[p.unit];
  const optionName = Object.keys(variants[0].options)[0] ?? "Variant";
  const inStock = variants.findIndex((v) => v.stockOnHand > 0);
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    brandSlug: p.brandSlug,
    categorySlug: p.categorySlug,
    modelNumber: p.modelNumber ?? "",
    unit: p.unit,
    unitLabel,
    gstRateBp: p.gstRateBp,
    gallery: p.gallery,
    highlights: [p.modelNumber || variants[0].label || units[p.unit]],
    badges: [],
    published: true,
    publishedAt: p.publishedAt,
    homeRank: p.isFeatured ? 1 : undefined,
    summary: p.shortDescription ?? "",
    description: p.description?.split(/\r?\n\s*\r?\n/) ?? [],
    specs: p.specs,
    kind: "BUYABLE",
    optionName,
    defaultVariant: Math.max(0, inStock),
    variants,
  };
}

export function storeCatalogue(data: StoreResponse): Catalogue {
  const categories: CategoryNode[] = [];
  const nodes = new Map<string, CategoryNode>();
  for (const { slug, name, blurb, storageKey } of data.categories) {
    nodes.set(slug, {
      slug,
      name,
      blurb,
      children: [],
      image: storageKey ? { src: "/media/" + storageKey, alt: name } : undefined,
    });
  }
  for (const { slug, parentSlug } of data.categories) {
    const node = nodes.get(slug)!;
    const parent = parentSlug && nodes.get(parentSlug);
    if (parent) parent.children.push({ slug, name: node.name, blurb: node.blurb });
    else categories.push(node);
  }
  return {
    categories,
    brands: data.brands.map((b) => ({ ...b, featured: true })),
    // these old store pages can't show a product without a price; storefront/ does
    products: data.products.filter((p) => p.sellingMode === "BUY_ONLINE").map(productRow),
    customerDisplay: data.customerDisplay,
    sample: false,
  };
}

// Share one snapshot across the header, listings, metadata and buy box for this request only.
export const getCatalogue = cache(async (): Promise<Catalogue> => {
  if (process.env.NODE_ENV !== "development") return sampleCatalogue;

  const origin = process.env.WEBSITE_API_ORIGIN ?? "http://127.0.0.1:8084";
  const response = await fetch(origin + "/api/v1/store/catalogue", { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load the published catalogue (HTTP " + response.status + ").");
  return storeCatalogue(await response.json());
});
