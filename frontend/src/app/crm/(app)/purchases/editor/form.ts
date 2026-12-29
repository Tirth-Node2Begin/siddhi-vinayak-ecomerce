import type { InventoryItem, PurchaseDetail, PurchaseFields } from "@/lib/crm-api";
import { inclGst } from "@/shared/gst";
import type { PurchaseForm, PurchaseLine } from "@/shared/schemas/purchase";

// How a purchase looks in the form and in the requests

export const EMPTY: PurchaseForm = {
  vendor: null,
  vendorInvoiceNumber: "",
  vendorInvoiceDate: "",
  items: [],
  invoice: null,
  notes: "",
};

export const toForm = (purchase: PurchaseDetail): PurchaseForm => ({
  vendor: purchase.vendor,
  vendorInvoiceNumber: purchase.vendorInvoiceNumber,
  vendorInvoiceDate: purchase.vendorInvoiceDate,
  items: purchase.items.map(
    ({ variantId, sku, variantLabel, productId, productName, unit, gstRateBp, quantity, costPricePaise }) => ({
      ...{ variantId, sku, variantLabel, productId, productName, unit, gstRateBp },
      quantity: String(quantity),
      costPricePaise,
    }),
  ),
  invoice: purchase.invoice && { uploadId: purchase.invoice.uploadId, name: purchase.invoice.name },
  notes: purchase.notes ?? "",
});

export const newLine = (item: InventoryItem): PurchaseLine => ({
  variantId: item.id,
  sku: item.sku,
  variantLabel: item.variantLabel,
  productId: item.productId,
  productName: item.productName,
  unit: item.unit,
  gstRateBp: item.gstRateBp,
  quantity: "",
  costPricePaise: null,
});

/** Of a checked form */
export const purchaseFields = (form: PurchaseForm): PurchaseFields => ({
  vendorId: form.vendor!.id,
  vendorInvoiceNumber: form.vendorInvoiceNumber,
  vendorInvoiceDate: form.vendorInvoiceDate,
  items: form.items.map(({ variantId, quantity, costPricePaise }) => ({
    variantId,
    quantity: Number(quantity),
    costPricePaise: costPricePaise!,
  })),
  invoiceUploadId: form.invoice?.uploadId ?? null,
  notes: form.notes || null,
});

/** The sums of one line in whole paise, like PurchaseService.php; null until quantity and cost are filled in. */
export function lineSums({ quantity, costPricePaise, gstRateBp }: PurchaseLine) {
  if (!/^\s*\d+\s*$/.test(quantity) || costPricePaise === null || Number.isNaN(costPricePaise)) return null;
  const taxablePaise = Number(quantity) * costPricePaise;
  const totalPaise = inclGst(taxablePaise, gstRateBp);
  return { taxablePaise, taxPaise: totalPaise - taxablePaise, totalPaise };
}

export function totalsOf(lines: PurchaseLine[]) {
  const sums = lines.map(lineSums);
  const add = (key: "taxablePaise" | "taxPaise" | "totalPaise") =>
    sums.reduce((total, line) => total + (line?.[key] ?? 0), 0);
  return {
    subtotalPaise: add("taxablePaise"),
    taxPaise: add("taxPaise"),
    totalPaise: add("totalPaise"),
    incomplete: sums.filter((line) => line === null).length,
  };
}
