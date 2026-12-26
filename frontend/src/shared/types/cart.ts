import type { PriceDisplayMode, ProductImage, ViewerPrice } from "@/shared/types/catalog";

export type CartNotice =
  | { code: "OUT_OF_STOCK" }
  | { code: "ONLY_N_LEFT"; available: number };

export type CartLine = {
  variantId: string;
  sku: string;
  productSlug: string;
  productName: string;
  brandName: string;
  variantLabel: string;
  optionName: string;
  image: ProductImage;
  unitPrice: ViewerPrice;
  /** Quantity after capping to stock. */
  quantity: number;
  lineTotalPaise: number;
  notice?: CartNotice;
};

/** A cart priced by the server for the current viewer. Nothing is saved. */
export type CartPreview = {
  lines: CartLine[];
  /** Variant ids that no longer exist or are not on sale; the client drops them. */
  unavailable: string[];
  itemCount: number;
  subtotalPaise: number;
  displayMode: PriceDisplayMode;
};
