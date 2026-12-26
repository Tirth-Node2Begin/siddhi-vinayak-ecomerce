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

export const PAYMENT_METHODS = { ONLINE: "Online", COD: "Cash on delivery" } as const;

export const DELIVERY_METHODS = { OWN_VEHICLE: "Own vehicle", COURIER: "Courier", TRANSPORT: "Transport" } as const;

export type OrderStatus = keyof typeof ORDER_STATUSES;
export type PaymentStatus = keyof typeof PAYMENT_STATUSES;
export type BuyerType = keyof typeof BUYER_TYPES;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;
export type DeliveryMethod = keyof typeof DELIVERY_METHODS;
