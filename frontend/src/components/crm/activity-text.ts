import type { ActivityEntry } from "@/lib/crm-api";
import { formatDate, formatDateTime, formatMoney, formatPhone } from "@/lib/format";
import {
  ADJUSTMENT_REASONS,
  ENQUIRY_STATUSES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PURCHASE_STATUSES,
  RETAILER_STATUSES,
  SELLING_MODES,
  STAFF_STATES,
  STATES,
} from "@/shared/constants";
import { PERMISSIONS } from "@/shared/permissions";

/** Every action of backend.md §7.13, as a sentence without the one who did it. */
export const ACTIONS: Record<string, string> = {
  "product.created": "Added a product",
  "product.updated": "Edited a product",
  "product.published": "Published a product",
  "product.unpublished": "Took a product off the website",
  "product.archived": "Archived a product",
  "product.restored": "Restored a product",
  "variant.created": "Added a variant",
  "variant.updated": "Edited a variant",
  "variant.prices_changed": "Changed prices",
  "category.created": "Added a category",
  "category.updated": "Edited a category",
  "category.deleted": "Deleted a category",
  "brand.created": "Added a brand",
  "brand.updated": "Edited a brand",
  "brand.deactivated": "Deactivated a brand",
  "brand.reactivated": "Reactivated a brand",
  "stock.adjusted": "Adjusted stock",
  "purchase.created": "Added a purchase",
  "purchase.updated": "Edited a purchase",
  "purchase.received": "Received a purchase",
  "purchase.cancelled": "Cancelled a purchase",
  "vendor.created": "Added a vendor",
  "vendor.updated": "Edited a vendor",
  "vendor.deactivated": "Deactivated a vendor",
  "vendor.reactivated": "Reactivated a vendor",
  "enquiry.updated": "Edited an enquiry",
  "enquiry.note_added": "Added a note to an enquiry",
  "retailer.approved": "Approved a retailer",
  "retailer.rejected": "Rejected a retailer",
  "retailer.suspended": "Suspended a retailer",
  "retailer.reactivated": "Reactivated a retailer",
  "order.cancelled_by_staff": "Cancelled an order",
  "order.refund_recorded": "Recorded a refund",
  "order.payment_recorded": "Recorded a payment",
  "staff.created": "Added a staff member",
  "staff.updated": "Edited a staff member",
  "staff.role_changed": "Changed a role of a staff member",
  "staff.deactivated": "Deactivated a staff member",
  "staff.reactivated": "Reactivated a staff member",
  "staff.password_reset": "Reset a password",
  "staff.password_changed": "Changed their own password",
  "staff.login": "Logged in",
  "staff.login_failed": "Wrong password at login",
  "role.created": "Added a role",
  "role.updated": "Edited a role",
  "role.deleted": "Deleted a role",
  "settings.updated": "Changed settings",
};

const list = (path: string) => (_id: string, label: string) => `/crm/${path}/?q=${encodeURIComponent(label)}`;
const view = (path: string) => (id: string) => `/crm/${path}/view/?id=${id}`;

/**
 * The types of ActivityQueryService::RECORDS, and the page of each. Categories have only their list.
 * Brands are not in the CRM any more, but old entries are about them.
 */
export const RECORDS: Record<string, { label: string; href?: (id: string, label: string) => string | undefined }> = {
  product: { label: "Product", href: view("products") },
  product_variant: { label: "Variant", href: view("products") },
  category: { label: "Category", href: list("categories") },
  brand: { label: "Brand" },
  vendor: { label: "Vendor", href: view("vendors") },
  purchase: { label: "Purchase", href: view("purchases") },
  order: { label: "Order", href: view("orders") },
  enquiry: { label: "Enquiry", href: view("enquiries") },
  retailer_profile: { label: "Retailer", href: view("retailers") },
  staff: { label: "Staff member", href: view("staff") },
  role: { label: "Role", href: view("roles") },
  settings: {
    label: "Settings",
    // that section is gone, but old entries are about it
    href: (key) => (key === "notifications" ? undefined : `/crm/settings/?section=${key}`),
  },
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const actionText = (action: string) => ACTIONS[action] ?? capital(action.replace(/[._]/g, " "));

/** "Vendor Volt Traders", or "Vendor" when the name is gone or not for this person. */
export function recordText({ type, label }: ActivityEntry["record"]) {
  const kind = RECORDS[type]?.label ?? capital(type.replaceAll("_", " "));
  return label ? { kind, label: type === "settings" ? capital(label) : label } : { kind, label: null };
}

export function recordHref({ type, openId, label }: ActivityEntry["record"]) {
  return openId && label ? RECORDS[type]?.href?.(openId, label) : undefined;
}

export const actorText = ({ type, name }: ActivityEntry["actor"]) =>
  name ?? { STAFF: "Staff member", USER: "Buyer", SYSTEM: "System" }[type];

/** Only names that don't explain themselves; the others are read from the field: lowStockLevel -> "Low stock level". */
const FIELDS: Record<string, string> = {
  accountNumber: "Bank account number",
  addressLine1: "Address",
  allowedGstRatesBp: "GST rates",
  archivedAt: "Archived on",
  assignedToId: "Given to",
  bank: "Bank details",
  buyerCanCancelUntil: "Buyers can cancel until",
  codEnabled: "Cash on delivery",
  codPincodePrefixes: "Pincodes with cash on delivery",
  costPricePaise: "Cost price",
  customerDisplay: "Prices for customers",
  datasheetUploadId: "Datasheet",
  freeAboveTaxablePaise: "Free delivery above",
  gstRateBp: "GST rate",
  gstin: "GSTIN",
  hsnCode: "HSN code",
  ifsc: "IFSC",
  images: "Photos",
  invoiceUploadId: "Invoice file",
  isActive: "Active",
  isPublished: "On the website",
  logoUploadId: "Logo",
  mrpPaise: "MRP",
  onlineEnabled: "Online payment",
  options: "Options",
  pan: "PAN",
  permissionKeys: "Permissions",
  quantityChange: "Change",
  retailerDisplay: "Prices for retailers",
  roundTotalToRupee: "Round totals to a rupee",
  sellingMode: "Sold on the website as",
  serviceablePincodePrefixes: "Pincodes we deliver to",
  sku: "SKU",
  slug: "Website address",
  smsEnabled: "SMS",
  specs: "Specifications",
  staffAlertEmails: "Alert emails for staff",
  stateCode: "State",
  stockOnHand: "Stock on hand",
  whatsapp: "WhatsApp",
  whatsappEnabled: "WhatsApp messages",
};

export function fieldText(field: string) {
  const name = field.split(".").at(-1)!;
  const words = name.replace(/(Paise|Bp|Id)$/, "").replace(/([A-Z]|\d+)/g, (part) => ` ${part.toLowerCase()}`);
  return FIELDS[name] ?? capital(words.trim());
}

const labels = (list: Record<string, { label: string }>) =>
  Object.fromEntries(Object.entries(list).map(([key, { label }]) => [key, label]));

/** Fields that hold a code, and what the codes mean */
const CODES: Record<string, Record<string, string>> = {
  status: {
    ...labels(ORDER_STATUSES),
    ...labels(ENQUIRY_STATUSES),
    ...labels(PURCHASE_STATUSES),
    ...labels(RETAILER_STATUSES),
    ...labels(STAFF_STATES),
  },
  state: { draft: "Draft", published: "Published", archived: "Archived" },
  paymentStatus: labels(PAYMENT_STATUSES),
  method: PAYMENT_METHODS,
  sellingMode: SELLING_MODES,
  reason: ADJUSTMENT_REASONS,
  buyerCanCancelUntil: labels(ORDER_STATUSES),
  customerDisplay: { INCL_GST: "With GST", PLUS_GST: "Without GST" },
  retailerDisplay: { INCL_GST: "With GST", PLUS_GST: "Without GST" },
  stateCode: STATES,
  permissionKeys: Object.fromEntries(PERMISSIONS.map(({ key, label }) => [key, label])),
};

/** A value of the log for people. A list gets a line for each part. */
export function valueText(field: string, value: unknown): string {
  const name = field.split(".").at(-1)!;
  if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) return "–";
  if (Array.isArray(value)) return value.map((part) => valueText(field, part)).join("\n");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (name.endsWith("Paise")) return formatMoney(value);
    if (name.endsWith("Bp")) return `${value / 100}%`;
    return value.toLocaleString("en-IN");
  }
  const text = String(value);
  if (name.endsWith("UploadId")) return "A file";
  // by the field, because an invoice number can look like a date too
  if (/(At|Date)$/.test(name)) {
    const iso = text.length > 10 ? `${text.replace(" ", "T")}Z` : text; // from the database, UTC
    if (Number.isNaN(Date.parse(iso))) return text;
    return text.length > 10 ? formatDateTime(iso) : formatDate(iso);
  }
  return CODES[name]?.[text] ?? formatPhone(text);
}
