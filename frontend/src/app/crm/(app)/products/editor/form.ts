import type { ProductDetail, ProductFields, ProductImage, VariantFields, VariantPrices } from "@/lib/crm-api";
import type { ProductForm, VariantRow } from "@/shared/schemas/product";

// How a product looks in the form and in the requests

export const EMPTY: ProductForm = {
  name: "",
  slug: "",
  categoryId: "",
  modelNumber: "",
  shortDescription: "",
  description: "",
  unit: "PIECE",
  sellingMode: "BUY_ONLINE",
  leadTime: "",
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
  categoryId: product.categoryId,
  modelNumber: product.modelNumber ?? "",
  shortDescription: product.shortDescription ?? "",
  description: product.description ?? "",
  unit: product.unit,
  sellingMode: product.sellingMode,
  leadTime: product.leadTime ?? "",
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
  categoryId: form.categoryId,
  modelNumber: form.modelNumber || null,
  shortDescription: form.shortDescription || null,
  description: form.description || null,
  hsnCode: form.hsnCode,
  gstRateBp: form.gstRateBp!, // the schema lets nothing else through
  unit: form.unit,
  sellingMode: form.sellingMode,
  leadTime: form.leadTime || null,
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
export function publishChecks({
  photos,
  variants,
  sellingMode,
  shortDescription,
  description,
}: Pick<ProductForm, "photos" | "variants" | "sellingMode" | "shortDescription" | "description">) {
  const active = variants.filter((row) => row.isActive);
  return [
    { key: "photo", label: "At least one photo", done: photos.length > 0 },
    { key: "variants", label: "At least one active variant", done: active.length > 0 },
    ...(sellingMode === "REQUEST_QUOTE"
      ? [
          {
            key: "scope",
            label: "A description of what you make",
            done: Boolean(shortDescription.trim() || description.trim()),
          },
        ]
      : active.map((row) => ({
          key: `prices:${row.sku.trim().toUpperCase()}`,
          label: `Both selling prices for ${row.sku.trim().toUpperCase() || "the variant without a SKU"}`,
          done: row.customerPricePaise !== null && row.retailerPricePaise !== null,
        }))),
  ];
}
