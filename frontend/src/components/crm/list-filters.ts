import { useQuery } from "@tanstack/react-query";
import { createParser } from "nuqs";
import type { Filter } from "@/components/crm/filter-bar";
import { getBrands, getCategories } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { date } from "@/shared/schemas/common";

export const parseAsDay = createParser({ parse: (text) => date.safeParse(text).data ?? null, serialize: String });

export const cityFilter = (cities: string[]): Filter => ({
  kind: "one",
  key: "city",
  label: "City",
  all: "All cities",
  searchable: true,
  options: cities.map((city) => ({ value: city, label: city })),
});

/** The server refuses anything else, so a mistyped address shows the whole list instead of an error. */
export const parseAsId = createParser({
  parse: (text) => (/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(text) ? text.toLowerCase() : null),
  serialize: String,
});

type Options = { value: string; label: string }[];

/** The rest of a filter whose options come from the server. A chosen one that isn't among them keeps a name too. */
const loaded = (plural: string, options: Options | undefined, failed: boolean, chosen: string | null) => ({
  options:
    !chosen || options?.some((option) => option.value === chosen)
      ? (options ?? [])
      : [...(options ?? []), { value: chosen, label: options || failed ? "Unknown" : "Loading…" }],
  hint: failed ? `Couldn't load the ${plural}. Reload the page to try again.` : undefined,
});

/** The Category and Brand filters of a list of products or variants, in that order. */
export function useCatalogFilters(
  { category, brand }: { category: string | null; brand: string | null },
  enabled: boolean,
): Filter[] {
  const categories = useQuery({ queryKey: qk.crm.categories(), queryFn: getCategories, enabled });
  const brands = useQuery({ queryKey: qk.crm.brands(), queryFn: getBrands, enabled });

  const categoryOptions = categories.data?.flatMap((parent) => [
    { value: parent.id, label: parent.children.length > 0 ? `${parent.name} (all)` : parent.name },
    ...parent.children.map((child) => ({ value: child.id, label: `${parent.name} › ${child.name}` })),
  ]);
  const brandOptions = brands.data?.map(({ id, name }) => ({ value: id, label: name }));
  return [
    {
      kind: "one",
      key: "category",
      label: "Category",
      all: "All categories",
      ...loaded("categories", categoryOptions, categories.isError, category),
    },
    {
      kind: "one",
      key: "brand",
      label: "Brand",
      all: "All brands",
      ...loaded("brands", brandOptions, brands.isError, brand),
    },
  ];
}
