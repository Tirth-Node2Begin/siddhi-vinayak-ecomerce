import "server-only";

import { inclGst } from "@/shared/gst";
import type { StockState, ViewerPrice } from "@/shared/types/catalog";
import type { Viewer } from "@/server/auth/viewer";
import type { PublicSettings } from "@/server/services/settings.service";
import type { VariantRow } from "@/server/catalog/sample-data";

/**
 * The ONLY place a stored variant price becomes a price for a viewer
 * (backend.md §7.1). Exactly one buyer price leaves this function.
 */
export function toViewerPrice(
  variant: Pick<VariantRow, "customerPricePaise" | "retailerPricePaise" | "mrpPaise">,
  product: { gstRateBp: number; unitLabel: string },
  viewer: Viewer,
  pricing: PublicSettings["pricing"],
): ViewerPrice {
  const { retailerPricePaise } = variant;
  const isTrade = viewer.buyerType === "RETAILER" && retailerPricePaise !== undefined;
  const displayMode = isTrade ? pricing.retailerDisplay : pricing.customerDisplay;
  const show = (exPaise: number) => (displayMode === "INCL_GST" ? inclGst(exPaise, product.gstRateBp) : exPaise);

  const price: ViewerPrice = {
    amountPaise: show(isTrade ? retailerPricePaise : variant.customerPricePaise),
    displayMode,
    gstRateBp: product.gstRateBp,
    unitLabel: product.unitLabel,
    isTradePrice: isTrade,
  };

  if (isTrade) {
    // The retailer compares against what a customer pays (incl. GST).
    price.retailComparePaise = inclGst(variant.customerPricePaise, product.gstRateBp);
  } else if (variant.mrpPaise !== null && variant.mrpPaise > variant.customerPricePaise) {
    price.mrpPaise = show(variant.mrpPaise);
  }
  return price;
}

export function toStockState(variant: Pick<VariantRow, "stockOnHand" | "lowStockLevel">): StockState {
  if (variant.stockOnHand <= 0) return { state: "OUT_OF_STOCK" };
  if (variant.stockOnHand <= variant.lowStockLevel) return { state: "LOW_STOCK", available: variant.stockOnHand };
  return { state: "IN_STOCK" };
}

/**
 * Line total for a viewer, in the same display mode as their price. GST is
 * worked out on the line's taxable amount (unit × quantity), not by
 * multiplying a rounded GST-inclusive unit price (backend.md §7.2).
 */
export function toViewerLineTotal(
  variant: Pick<VariantRow, "customerPricePaise" | "retailerPricePaise">,
  product: { gstRateBp: number },
  viewer: Viewer,
  pricing: PublicSettings["pricing"],
  quantity: number,
): number {
  const { retailerPricePaise } = variant;
  const isTrade = viewer.buyerType === "RETAILER" && retailerPricePaise !== undefined;
  const displayMode = isTrade ? pricing.retailerDisplay : pricing.customerDisplay;
  const taxable = (isTrade ? retailerPricePaise : variant.customerPricePaise) * quantity;
  return displayMode === "INCL_GST" ? inclGst(taxable, product.gstRateBp) : taxable;
}
