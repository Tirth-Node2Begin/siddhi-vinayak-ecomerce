import type { QueryClient } from "@tanstack/react-query";
import type {
  ActivityQuery,
  CustomerQuery,
  EnquiryQuery,
  InventoryQuery,
  MovementQuery,
  OrderQuery,
  Period,
  ProductQuery,
  PurchaseQuery,
  RetailerQuery,
  StaffQuery,
  VendorQuery,
} from "@/lib/crm-api";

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
    gstRates: () => ["crm", "gst-rates"] as const,
    enquiries: (...query: [EnquiryQuery?]) => ["crm", "enquiries", ...query] as const,
    enquiry: (id: string) => ["crm", "enquiry", id] as const,
    customers: (...query: [CustomerQuery?]) => ["crm", "customers", ...query] as const,
    /** `page` of the order history. Without it: every page of this customer. */
    customer: (id: string, ...page: [number?]) => ["crm", "customer", id, ...page] as const,
    retailers: (...query: [RetailerQuery?]) => ["crm", "retailers", ...query] as const,
    retailer: (id: string) => ["crm", "retailer", id] as const,
    inventory: (...query: [InventoryQuery?]) => ["crm", "inventory", ...query] as const,
    /** Without the variant: every history that was opened. */
    movements: (...args: [variantId?: string, query?: MovementQuery]) => ["crm", "movements", ...args] as const,
    vendors: (...query: [VendorQuery?]) => ["crm", "vendors", ...query] as const,
    vendor: (...id: [string?]) => ["crm", "vendor", ...id] as const,
    purchases: (...query: [PurchaseQuery?]) => ["crm", "purchases", ...query] as const,
    purchase: (...id: [string?]) => ["crm", "purchase", ...id] as const,
    staff: (...query: [StaffQuery?]) => ["crm", "staff", ...query] as const,
    staffMember: (...id: [string?]) => ["crm", "staff-member", ...id] as const,
    roles: () => ["crm", "roles"] as const,
    role: (...id: [string?]) => ["crm", "role", ...id] as const,
    settings: () => ["crm", "settings"] as const,
    activity: (...query: [ActivityQuery?]) => ["crm", "activity", ...query] as const,
  },
};

const refresh = (client: QueryClient, ...keys: (readonly unknown[])[]) =>
  Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));

/** After a change to a product. Categories show how many they have; stock and low stock go by its variants. */
export const refreshProductLists = (client: QueryClient) =>
  refresh(client, qk.crm.products(), qk.crm.categories(), qk.crm.inventory(), qk.crm.movements(), qk.crm.dashboard());

/** After an adjustment. An open product shows its stock too. */
export const refreshStock = (client: QueryClient) =>
  refresh(client, qk.crm.inventory(), qk.crm.movements(), qk.crm.product(), qk.crm.dashboard());

/** After saving or cancelling a draft. A vendor shows its latest purchases. */
export const refreshPurchases = (client: QueryClient) =>
  refresh(client, qk.crm.purchases(), qk.crm.purchase(), qk.crm.vendor());

/** After receiving a purchase, which also changes stock and the latest cost. */
export const refreshReceipt = (client: QueryClient) => Promise.all([refreshPurchases(client), refreshStock(client)]);

/** After a change to a vendor. Purchases show the name. */
export const refreshVendors = (client: QueryClient) =>
  refresh(client, qk.crm.vendors(), qk.crm.vendor(), qk.crm.purchases(), qk.crm.purchase());

/** After a change to a category. Products show its name, and search and filters go by it. */
export const refreshCatalogue = (client: QueryClient) =>
  Promise.all([refreshProductLists(client), refresh(client, qk.crm.product())]);

/**
 * After a change to a staff member or a role. Staff show the name of their role, and roles count their staff.
 * The own account too: the name, the role and the rights in the menu come from it.
 */
export const refreshStaffAndRoles = (client: QueryClient) =>
  refresh(client, qk.crm.staff(), qk.crm.staffMember(), qk.crm.roles(), qk.crm.role(), qk.crm.activity(), qk.crm.me());

/** After saving settings. Products choose from the GST rates, and the retailer review from the reasons. */
export const refreshSettings = (client: QueryClient) =>
  refresh(client, qk.crm.settings(), qk.crm.gstRates(), ["crm", "retailer"], qk.crm.activity());
