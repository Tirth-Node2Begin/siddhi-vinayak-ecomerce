// GST state codes
export const STATES = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
} as const;

export type StateCode = keyof typeof STATES;

// The words and the colour of every status: docs/color-theme.md §4
export const ORDER_STATUSES = {
  AWAITING_PAYMENT: { label: "Awaiting payment", tone: "warning" },
  PLACED: { label: "Placed", tone: "info" },
  CONFIRMED: { label: "Confirmed", tone: "info" },
  PACKED: { label: "Packed", tone: "info" },
  DISPATCHED: { label: "Dispatched", tone: "info" },
  OUT_FOR_DELIVERY: { label: "Out for delivery", tone: "info" },
  DELIVERED: { label: "Delivered", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
} as const;

export const PAYMENT_STATUSES = {
  UNPAID: { label: "Unpaid", tone: "warning" },
  PAID: { label: "Paid", tone: "success" },
  REFUND_PENDING: { label: "Refund pending", tone: "warning" },
  REFUNDED: { label: "Refunded", tone: "neutral" },
} as const;

export const BUYER_TYPES = { CUSTOMER: "Customer", RETAILER: "Retailer" } as const;

export const PAYMENT_METHODS = {
  ONLINE: "Online",
  COD: "Cash on delivery",
  ON_CONFIRMATION: "Agreed when confirming",
} as const;

export const DELIVERY_METHODS = { OWN_VEHICLE: "Own vehicle", COURIER: "Courier", TRANSPORT: "Transport" } as const;

export const RETAILER_STATUSES = {
  PENDING: { label: "Pending", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
  SUSPENDED: { label: "Suspended", tone: "neutral" },
} as const;

/** The login of a buyer. A retailer also has a RETAILER_STATUS. */
export const ACCOUNT_STATUSES = {
  ACTIVE: { label: "Active", tone: "success" },
  DISABLED: { label: "Disabled", tone: "neutral" },
} as const;

/** Of a staff member. LOCKED: active, but after five wrong passwords nobody can log in for 15 minutes. */
export const STAFF_STATES = {
  ACTIVE: { label: "Active", tone: "success" },
  LOCKED: { label: "Locked", tone: "warning" },
  DEACTIVATED: { label: "Deactivated", tone: "neutral" },
} as const;

/** Of a variant */
export const STOCK_STATUSES = {
  IN_STOCK: { label: "In stock", tone: "success" },
  LOW: { label: "Low stock", tone: "warning" },
  OUT: { label: "Out of stock", tone: "danger" },
  DISCONTINUED: { label: "Discontinued", tone: "neutral" },
} as const;

export const PURCHASE_STATUSES = {
  DRAFT: { label: "Draft", tone: "warning" },
  RECEIVED: { label: "Received", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
} as const;

/** A message or a quote request from the website. The same as EnquiryService::STATUSES */
export const ENQUIRY_STATUSES = {
  NEW: { label: "New", tone: "warning" },
  IN_PROGRESS: { label: "In progress", tone: "info" },
  QUOTED: { label: "Quoted", tone: "info" },
  WON: { label: "Won", tone: "success" },
  CLOSED: { label: "Closed", tone: "neutral" },
} as const;

export const ENQUIRY_KINDS = { MESSAGE: "Message", QUOTE: "Quote request" } as const;

/** How the website sells a product */
export const SELLING_MODES = { BUY_ONLINE: "Buy online", REQUEST_QUOTE: "Request a quote" } as const;

export const MOVEMENT_TYPES = {
  PURCHASE_RECEIVED: "Purchase received",
  ORDER_PLACED: "Order placed",
  ORDER_CANCELLED: "Order cancelled",
  RETURN: "Return",
  ADJUSTMENT: "Adjustment",
} as const;

export const ADJUSTMENT_REASONS = {
  DAMAGED: "Damaged",
  COUNT_CORRECTION: "Count correction",
  SAMPLE: "Sample",
  OTHER: "Other",
} as const;

export const BUSINESS_TYPES = {
  RETAIL_SHOP: "Retail shop",
  ELECTRICAL_CONTRACTOR: "Electrical contractor",
  PANEL_BUILDER: "Panel builder",
  OTHER: "Other",
} as const;

/** In the order of the review. The last one is optional. */
export const RETAILER_DOCUMENTS = {
  GST_CERTIFICATE: "GST certificate",
  PAN_CARD: "PAN card",
  SHOP_PHOTO: "Shop photo",
  UDYAM_OR_LICENCE: "Udyam or licence",
} as const;

export type RetailerStatus = keyof typeof RETAILER_STATUSES;
export type AccountStatus = keyof typeof ACCOUNT_STATUSES;
export type StaffState = keyof typeof STAFF_STATES;
export type BusinessType = keyof typeof BUSINESS_TYPES;
export type RetailerDocumentKind = keyof typeof RETAILER_DOCUMENTS;
export type StockStatus = keyof typeof STOCK_STATUSES;
export type PurchaseStatus = keyof typeof PURCHASE_STATUSES;
export type EnquiryStatus = keyof typeof ENQUIRY_STATUSES;
export type EnquiryKind = keyof typeof ENQUIRY_KINDS;
export type SellingMode = keyof typeof SELLING_MODES;
export type MovementType = keyof typeof MOVEMENT_TYPES;
export type AdjustmentReason = keyof typeof ADJUSTMENT_REASONS;
export type OrderStatus = keyof typeof ORDER_STATUSES;
export type PaymentStatus = keyof typeof PAYMENT_STATUSES;
export type BuyerType = keyof typeof BUYER_TYPES;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;
export type DeliveryMethod = keyof typeof DELIVERY_METHODS;
