import type { OrderQuery, Period } from "@/lib/crm-api";

/** Every TanStack Query key in one place. Without its argument a key matches all of its kind: `orders()` = every list. */
export const qk = {
  crm: {
    me: () => ["crm", "me"] as const,
    dashboard: (...period: [Period?]) => ["crm", "dashboard", ...period] as const,
    orders: (...query: [OrderQuery?]) => ["crm", "orders", ...query] as const,
    order: (id: string) => ["crm", "order", id] as const,
    vendors: (...query: [{ q?: string }?]) => ["crm", "vendors", ...query] as const,
  },
};
