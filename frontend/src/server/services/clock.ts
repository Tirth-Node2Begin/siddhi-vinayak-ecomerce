import "server-only";

import { cacheLife } from "next/cache";

/** Current year for the footer. Cached so the page can still be prerendered. */
export async function getCurrentYear(): Promise<number> {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}
