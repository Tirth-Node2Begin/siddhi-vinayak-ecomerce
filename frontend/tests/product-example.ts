import type { Brand, Category, ProductDetail, Subcategory } from "@/lib/crm-api";
import type { ProductForm } from "@/shared/schemas/product";

const ENTRY = { isActive: true, productCount: 0, archivedCount: 0, updatedAt: "2026-12-29T06:00:00.000Z" };
export const brand = (id: string, name: string): Brand => ({
  ...ENTRY,
  id,
  name,
  slug: name.toLowerCase().replaceAll(" ", "-"),
  logo: null,
});
export const category = (id: string, name: string, parentId: string | null = null): Subcategory => ({
  ...ENTRY,
  id,
  parentId,
  name,
  slug: name.toLowerCase().replaceAll(" ", "-"),
  description: null,
  sortOrder: 0,
  image: null,
});

export const BRAND = brand("10000000-0000-4000-8000-000000000001", "Philips");
const LIGHTING = "20000000-0000-4000-8000-000000000001";
export const CATEGORIES: Category[] = [
  {
    ...category(LIGHTING, "Lighting"),
    children: [category("20000000-0000-4000-8000-000000000002", "Street lights", LIGHTING)],
  },
  { ...category("20000000-0000-4000-8000-000000000003", "Cables"), children: [] },
];
export const PRODUCT_ID = "30000000-0000-4000-8000-000000000001";
const V1 = "40000000-0000-4000-8000-000000000001";
const V2 = "40000000-0000-4000-8000-000000000002";

/** Typed in, nothing saved yet. The photo shows the second variant. */
export const streetLight = (): ProductForm => ({
  name: "Test LED Street Light",
  slug: "test-led-street-light",
  brandId: BRAND.id,
  categoryId: CATEGORIES[0].children[0].id,
  modelNumber: "TSL-2",
  shortDescription: "",
  description: "",
  unit: "PIECE",
  datasheet: null,
  photos: [{ uploadId: "u1", url: "/media/products/u1.webp", alt: "", variant: "new-2" }],
  specs: [{ name: "IP rating", value: "IP65" }],
  variants: [
    {
      key: "new-1",
      sku: "TSL-70-57",
      label: "70 W · 5700 K",
      options: [
        { name: "Wattage", value: "70 W" },
        { name: "Colour temperature", value: "5700 K" },
      ],
      lowStockLevel: "5",
      sortOrder: 0,
      isActive: true,
      mrpPaise: 130000,
      customerPricePaise: 100000,
      retailerPricePaise: 90000,
    },
    {
      key: "new-2",
      sku: "TSL-100-40",
      label: "100 W · 4000 K",
      options: [
        { name: "Wattage", value: "100 W" },
        { name: "Colour temperature", value: "4000 K" },
      ],
      lowStockLevel: "0",
      sortOrder: 1,
      isActive: true,
      mrpPaise: null,
      customerPricePaise: 150000,
      retailerPricePaise: 135000,
    },
  ],
  hsnCode: "940542",
  gstRateBp: 1800,
});

/** The same one from GET /crm/products/{id} */
export function savedProduct(change: Partial<ProductDetail> = {}): ProductDetail {
  const { variants, photos } = streetLight();
  return {
    id: PRODUCT_ID,
    version: 4,
    name: "Test LED Street Light",
    slug: "test-led-street-light",
    brandId: BRAND.id,
    brandName: BRAND.name,
    categoryId: CATEGORIES[0].children[0].id,
    categoryName: "Street lights",
    modelNumber: "TSL-2",
    shortDescription: null,
    description: null,
    hsnCode: "940542",
    gstRateBp: 1800,
    unit: "PIECE",
    state: "draft",
    publishedAt: null,
    createdAt: "2026-12-24T10:00:00.000Z",
    updatedAt: "2026-12-24T10:12:00.000Z",
    updatedBy: "Priya",
    datasheet: null,
    images: photos.map(({ uploadId, url }) => ({ uploadId, url, alt: null, variantId: null })),
    specs: [{ name: "IP rating", value: "IP65" }],
    variants: variants.map(({ key, lowStockLevel, ...row }) => ({
      ...row,
      id: key === "new-1" ? V1 : V2,
      version: 2,
      lowStockLevel: Number(lowStockLevel),
      stockOnHand: 0,
    })),
    ...change,
  };
}
