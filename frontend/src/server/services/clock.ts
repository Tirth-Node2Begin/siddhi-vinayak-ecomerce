import "server-only";

/** Current year for the footer. */
export async function getCurrentYear(): Promise<number> {
  return new Date().getFullYear();
}
