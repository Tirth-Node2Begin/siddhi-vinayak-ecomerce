import type { QueryClient } from "@tanstack/react-query";
import type { CustomerQuery, OrderQuery, Period, ProductQuery, RetailerQuery, VendorQuery } from "@/lib/crm-api";

/** Every TanStack Query key in one place. Without its argument a key matches all of its kind: `orders()` = every list. */
export const qk = {
  crm: {
    me: () => ["crm", "me"] as const,
    dashboard: (...period: [Period?]) => ["crm", "dashboard", ...period] as const,
    orders: (...query: [OrderQuery?]) => ["crm", "orders", ...query] as const,
    order: (id: string) => ["crm", "order", id] as const,
    products: (...query: [ProductQuery?]) => ["crm", "products", ...query] as const,
    /** Without the id: every product that was opened. */
    product: (...id: [string?]) => ["crm", "product", ...id] as const,
    categories: () => ["crm", "categories"] as const,
    brands: () => ["crm", "brands"] as const,
    gstRates: () => ["crm", "gst-rates"] as const,
    customers: (...query: [CustomerQuery?]) => ["crm", "customers", ...query] as const,
    /** `page` of the order history. Without it: every page of this customer. */
    customer: (id: string, ...page: [number?]) => ["crm", "customer", id, ...page] as const,
    retailers: (...query: [RetailerQuery?]) => ["crm", "retailers", ...query] as const,
    retailer: (id: string) => ["crm", "retailer", id] as const,
    vendors: (...query: [VendorQuery?]) => ["crm", "vendors", ...query] as const,
  },
};

const refresh = (client: QueryClient, ...keys: (readonly unknown[])[]) =>
  Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));

/** After a change to a product. Categories and brands show how many they have. */
export const refreshProductLists = (client: QueryClient) =>
  refresh(client, qk.crm.products(), qk.crm.categories(), qk.crm.brands());

/** After a change to a category or brand. Products show both names, and search and filters go by them. */
export const refreshCatalogue = (client: QueryClient) =>
  Promise.all([refreshProductLists(client), refresh(client, qk.crm.product())]);
