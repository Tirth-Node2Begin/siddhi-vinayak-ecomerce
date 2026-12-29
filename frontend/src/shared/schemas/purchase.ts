import { z } from "zod";
import type { Vendor } from "@/lib/crm-api";
import type { Unit } from "@/lib/format";
import { MAX_PRICE_PAISE } from "../pricing";
import { date, requiredText } from "./common";

/** Today in India, which is always 5:30 ahead: "2026-12-29" */
export const today = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

const line = z.object({
  // what the form shows of the SKU
  variantId: z.string(),
  sku: z.string(),
  variantLabel: z.string(),
  productId: z.string(),
  productName: z.string(),
  unit: z.custom<Unit>(),
  gstRateBp: z.number(),
  quantity: z
    .string()
    .trim()
    .min(1, "Fill in this field.")
    .regex(/^\d+$/, "Enter a whole number.")
    .refine((text) => Number(text) >= 1, "Enter 1 or more.")
    .refine((text) => Number(text) <= 1_000_000, "Enter 10,00,000 or less."),
  /** For one, without GST. null while it is empty, NaN while the text is not an amount (MoneyInput) */
  costPricePaise: z
    .number("Enter an amount like 1180 or 1180.50.")
    .max(MAX_PRICE_PAISE, "Enter ₹21,00,000 or less.")
    .nullable()
    .refine((paise) => paise !== null, "Fill in this field."),
});

/** The rules of PurchaseFields.php. The server also knows which vendors and SKUs can still be bought. */
export const purchaseSchema = z.object({
  vendor: z
    .custom<Pick<Vendor, "id" | "name" | "gstin" | "isActive"> | null>()
    .refine((vendor) => vendor !== null, "Choose a vendor."),
  vendorInvoiceNumber: requiredText(40),
  vendorInvoiceDate: date.refine((day) => day <= today(), "This date is in the future."),
  items: z.array(line).min(1, "Add at least one SKU.").max(200, "A purchase can have 200 lines."),
  invoice: z.object({ uploadId: z.string(), name: z.string() }).nullable(),
  notes: z.string().trim().max(500, "Use at most 500 characters."),
});

export type PurchaseForm = z.input<typeof purchaseSchema>;
export type PurchaseLine = PurchaseForm["items"][number];
