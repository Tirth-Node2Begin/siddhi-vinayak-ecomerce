import type { OrderQuery, Period, ProductQuery, VendorQuery } from "@/lib/crm-api";

/** Every TanStack Query key in one place. Without its argument a key matches all of its kind: `orders()` = every list. */
export const qk = {
  crm: {
    me: () => ["crm", "me"] as const,
    dashboard: (...period: [Period?]) => ["crm", "dashboard", ...period] as const,
    orders: (...query: [OrderQuery?]) => ["crm", "orders", ...query] as const,
    order: (id: string) => ["crm", "order", id] as const,
    products: (...query: [ProductQuery?]) => ["crm", "products", ...query] as const,
    product: (id: string) => ["crm", "product", id] as const,
    categories: () => ["crm", "categories"] as const,
    brands: () => ["crm", "brands"] as const,
    gstRates: () => ["crm", "gst-rates"] as const,
    vendors: (...query: [VendorQuery?]) => ["crm", "vendors", ...query] as const,
  },
};
