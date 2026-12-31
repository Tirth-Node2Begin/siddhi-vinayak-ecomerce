import type { QueryClient } from "@tanstack/react-query";
import type { Brand } from "@/lib/crm-api";
import { qk, refreshCatalogue } from "@/lib/query-keys";

/** The brand as it is on the server now, undefined when it is gone. Throws when the list can't be loaded. */
export async function latestBrand(client: QueryClient, id: string) {
  await refreshCatalogue(client);
  // a failed refresh keeps the old list, and that isn't the latest version
  const { data, error } = client.getQueryState<Brand[]>(qk.crm.brands()) ?? {};
  if (error) throw error;
  return data?.find((brand) => brand.id === id);
}
