import type { ProductDetail, ProductFields, ProductImage, VariantFields, VariantPrices } from "@/lib/crm-api";
import type { ProductForm, VariantRow } from "@/shared/schemas/product";

// How a product looks in the form and in the requests

export const EMPTY: ProductForm = {
  name: "",
  slug: "",
  brandId: "",
  categoryId: "",
  modelNumber: "",
  shortDescription: "",
  description: "",
  unit: "PIECE",
  datasheet: null,
  photos: [],
  specs: [],
  variants: [],
  hsnCode: "",
  gstRateBp: null,
};

export const toForm = (product: ProductDetail): ProductForm => ({
  name: product.name,
  slug: product.slug,
  brandId: product.brandId,
  categoryId: product.categoryId,
  modelNumber: product.modelNumber ?? "",
  shortDescription: product.shortDescription ?? "",
  description: product.description ?? "",
  unit: product.unit,
  datasheet: product.datasheet,
  photos: product.images.map(({ uploadId, url, alt, variantId }) => ({
    uploadId,
    url,
    alt: alt ?? "",
    variant: variantId ?? "",
  })),
  specs: product.specs,
  variants: product.variants.map((variant) => ({
    key: variant.id,
    sku: variant.sku,
    label: variant.label,
    options: variant.options,
    lowStockLevel: String(variant.lowStockLevel),
    sortOrder: variant.sortOrder,
    isActive: variant.isActive,
    mrpPaise: variant.mrpPaise,
    customerPricePaise: variant.customerPricePaise,
    retailerPricePaise: variant.retailerPricePaise,
  })),
  hsnCode: product.hsnCode,
  gstRateBp: product.gstRateBp,
});

export const productFields = (form: ProductForm): ProductFields => ({
  name: form.name,
  slug: form.slug,
  brandId: form.brandId,
  categoryId: form.categoryId,
  modelNumber: form.modelNumber || null,
  shortDescription: form.shortDescription || null,
  description: form.description || null,
  hsnCode: form.hsnCode,
  gstRateBp: form.gstRateBp!, // the schema lets nothing else through
  unit: form.unit,
  datasheetUploadId: form.datasheet?.uploadId ?? null,
});

export const variantFields = (row: VariantRow): VariantFields => ({
  sku: row.sku,
  label: row.label,
  options: row.options,
  lowStockLevel: Number(row.lowStockLevel),
  sortOrder: row.sortOrder,
  isActive: row.isActive,
});

export const variantPrices = (row: VariantRow): VariantPrices => ({
  mrpPaise: row.mrpPaise,
  customerPricePaise: row.customerPricePaise,
  retailerPricePaise: row.retailerPricePaise,
});

/** `idOf`: the variant's ID for the key of its row */
export const productImages = (
  photos: ProductForm["photos"],
  idOf: (key: string) => string,
): Omit<ProductImage, "url">[] =>
  photos.map(({ uploadId, alt, variant }) => ({
    uploadId,
    alt: alt || null,
    variantId: variant ? idOf(variant) : null,
  }));

/** What a product needs before it can be on the website, and what it already has. The keys are those of the API. */
export function publishChecks({ photos, variants }: Pick<ProductForm, "photos" | "variants">) {
  const active = variants.filter((row) => row.isActive);
  return [
    { key: "photo", label: "At least one photo", done: photos.length > 0 },
    { key: "variants", label: "At least one active variant", done: active.length > 0 },
    ...active.map((row) => ({
      key: `prices:${row.sku.trim().toUpperCase()}`,
      label: `Both selling prices for ${row.sku.trim().toUpperCase() || "the variant without a SKU"}`,
      done: row.customerPricePaise !== null && row.retailerPricePaise !== null,
    })),
  ];
}

/** Also over plain http on the shop's network, where crypto.randomUUID doesn't exist */
export function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export const slugify = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 220)
    .replace(/^-|-$/g, "");
