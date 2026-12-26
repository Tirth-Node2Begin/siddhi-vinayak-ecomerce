import "server-only";

/**
 * Who is looking at the store (backend.md §5.5). The price a page shows is
 * decided from this on the server, never in the browser.
 */
export type Viewer =
  | { kind: "VISITOR"; buyerType: "CUSTOMER" }
  | { kind: "USER"; userId: string; buyerType: "CUSTOMER" | "RETAILER"; name: string };

/** Anonymous viewer. Also used for public data such as JSON-LD and metadata. */
export const VISITOR: Viewer = { kind: "VISITOR", buyerType: "CUSTOMER" };

/**
 * Store accounts are not built yet (frontend.md §18 step 3), so everyone is a
 * visitor. When sessions land, this reads the session cookie and re-checks the
 * account and retailer status in the database on every request. Callers
 * already render price-bearing UI inside <Suspense>, so switching this to a
 * cookie read needs no page changes.
 */
export async function getViewer(): Promise<Viewer> {
  return VISITOR;
}
