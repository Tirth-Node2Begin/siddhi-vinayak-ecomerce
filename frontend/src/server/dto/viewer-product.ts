import "server-only";

import type { ViewerProduct, ViewerProductDetail } from "@/shared/types/catalog";
import type { Viewer } from "@/server/auth/viewer";
import type { PublicSettings } from "@/server/services/settings.service";
import { toStockState, toViewerPrice } from "@/server/services/pricing.service";
import { BRANDS, CATEGORIES, type ProductRow } from "@/server/catalog/sample-data";

function brandOf(slug: string) {
  const brand = BRANDS.find((b) => b.slug === slug);
  return { name: brand?.name ?? slug, slug };
}

export function categoryOf(slug: string) {
  for (const parent of CATEGORIES) {
    const child = parent.children.find((c) => c.slug === slug);
    if (child) return { name: child.name, slug: child.slug, parentSlug: parent.slug };
  }
  return { name: slug, slug, parentSlug: slug };
}

/**
 * Turns a stored product into the store shape for ONE viewer (backend.md §7.1).
 * Never copies retailerPricePaise, customerPricePaise or costPricePaise across —
 * only the ViewerPrice built for this viewer.
 */
export function toViewerProduct(row: ProductRow, viewer: Viewer, pricing: PublicSettings["pricing"]): ViewerProduct {
  const base = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: brandOf(row.brandSlug),
    modelNumber: row.modelNumber,
    category: categoryOf(row.categorySlug),
    image: row.gallery[0],
    highlights: row.highlights,
    badges: row.badges,
  };

  if (row.kind === "QUOTE") {
    return { ...base, kind: "QUOTE", quoteTypes: row.quoteTypes, leadTime: row.leadTime, quoteNote: row.quoteNote };
  }

  const active = row.variants.filter((v) => v.active);
  const defaultId = row.variants[row.defaultVariant]?.id;
  return {
    ...base,
    kind: "BUYABLE",
    optionName: row.optionName,
    priceNote: row.priceNote,
    defaultVariant: Math.max(
      0,
      active.findIndex((v) => v.id === defaultId),
    ),
    variants: active.map((v) => ({
      id: v.id,
      sku: v.sku,
      label: v.label,
      options: v.options,
      swatch: v.swatch,
      price: toViewerPrice(v, row, viewer, pricing),
      stock: toStockState(v),
    })),
  };
}

/** Product page shape: the viewer product plus gallery, specs and copy. */
export function toViewerProductDetail(
  row: ProductRow,
  viewer: Viewer,
  pricing: PublicSettings["pricing"],
): ViewerProductDetail {
  return {
    ...toViewerProduct(row, viewer, pricing),
    gallery: row.gallery,
    summary: row.summary,
    description: row.description,
    specs: row.specs,
    unitLabel: row.unitLabel,
  };
}
