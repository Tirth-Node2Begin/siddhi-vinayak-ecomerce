"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ImageIcon, Package, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  createParser,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
  type inferParserType,
} from "nuqs";
import { useEffect, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { PRODUCT_STATES, ProductStateBadge } from "@/components/crm/product-state-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getBrands, getCategories, getProducts, photoUrl, type ProductListItem } from "@/lib/crm-api";
import { formatDateTime } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { rememberProductList } from "./last-list";

const COLUMNS: Column<ProductListItem>[] = [
  {
    key: "name",
    head: "Product",
    sortable: true,
    card: "1 left",
    className: "w-full whitespace-normal",
    cell: (product) => (
      <span className="flex items-center gap-3">
        {product.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimizer, and this is the small file
          <img
            src={photoUrl(product.photoUrl, 320)}
            alt=""
            width={40}
            height={40}
            loading="lazy"
            className="size-10 shrink-0 rounded-field bg-bg-selected object-cover"
          />
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-field bg-bg-selected text-text-muted">
            <ImageIcon aria-hidden className="size-5" />
          </span>
        )}
        <span className="min-w-0 max-md:wrap-anywhere">
          {product.name}
          <span className="block text-xs font-normal text-text-secondary">{product.modelNumber}</span>
        </span>
      </span>
    ),
  },
  { key: "brandName", head: "Brand", card: "2 left", cell: (product) => product.brandName },
  {
    key: "categoryName",
    head: "Category",
    card: "3 left",
    className: "max-md:whitespace-normal md:@max-[52rem]:hidden",
    cell: (product) => product.categoryName,
  },
  {
    key: "variantCount",
    head: "Variants",
    right: true,
    card: "2 right",
    className: "md:@max-[52rem]:hidden",
    cell: (product) => (
      <>
        {product.variantCount}
        {/* the column has no heading on phones */}
        <span className="md:hidden"> {product.variantCount === 1 ? "variant" : "variants"}</span>
      </>
    ),
  },
  {
    key: "state",
    head: "State",
    card: "1 right",
    className: "md:text-center",
    cell: (product) => <ProductStateBadge state={product.state} />,
  },
  {
    key: "updatedAt",
    head: "Last update",
    sortable: true,
    card: "3 right",
    cell: (product) => <span className="tabular-nums">{formatDateTime(product.updatedAt)}</span>,
  },
];

export function ProductsTable(
  props: Omit<ComponentProps<typeof DataTable<ProductListItem>>, "label" | "columns" | "href">,
) {
  return (
    <DataTable
      {...props}
      label="Products"
      columns={COLUMNS}
      href={(product) => `/crm/products/view/?id=${product.id}`}
    />
  );
}

// the server refuses anything else, so a mistyped address shows the whole list instead of an error
const parseAsId = createParser({
  parse: (text) => (/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(text) ? text : null),
  serialize: String,
});

const STATES = ["draft", "published", "archived"] as const;

// The names in the address are those of the API (backend.md §8.8), so the whole query goes there as it is
const ADDRESS = {
  q: parseAsString.withDefault(""),
  category: parseAsId,
  brand: parseAsId,
  state: parseAsStringLiteral(STATES),
  sort: parseAsStringLiteral(["updatedAt:desc", "updatedAt:asc", "name:asc", "name:desc"]).withDefault(
    "updatedAt:desc",
  ),
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { category: null, brand: null, state: null, page: null };

type Options = { value: string; label: string }[];

/** The rest of a filter whose options come from the server. A chosen one that isn't among them keeps a name too. */
const loaded = (plural: string, options: Options | undefined, failed: boolean, chosen: string | null) => ({
  options:
    !chosen || options?.some((option) => option.value === chosen)
      ? (options ?? [])
      : [...(options ?? []), { value: chosen, label: options || failed ? "Unknown" : "Loading…" }],
  hint: failed ? `Couldn't load the ${plural}. Reload the page to try again.` : undefined,
});

function useFilters({ category, brand }: Query, enabled: boolean): Filter[] {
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
    {
      kind: "one",
      key: "state",
      label: "State",
      all: "All except archived",
      options: STATES.map((value) => ({ value, label: PRODUCT_STATES[value].label })),
    },
  ];
}

export function ProductsList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const enabled = !!me && can("catalog.view");
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const query = { ...address, page };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.products(query),
    queryFn: () => getProducts(query),
    placeholderData: keepPreviousData,
    enabled,
  });
  const filters = useFilters(address, enabled);

  const search = useSearchParams().toString();
  useEffect(() => rememberProductList(search), [search]);

  if (!can("catalog.view")) return <NotAllowed title="Products" />;

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });

  const add = !!me && can("catalog.edit") && (
    <Link href="/crm/products/new/" className={buttonClass({ variant: "crm-action" })}>
      <Plus aria-hidden className="size-4" />
      Add product
    </Link>
  );
  const total = data?.total ?? 0;
  const filtered = !!(address.q || address.category || address.brand || address.state);
  const none = !isError && data?.total === 0 && !filtered;
  return (
    <>
      <PageHeader
        title="Products"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        toolbar={
          <FilterBar
            filters={filters}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => setAddress(NO_FILTERS, { history: "push" })}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["product", "products"]}
            action={!none && add}
          />
        }
      />
      <ProductsTable
        rows={data?.items}
        sort={address.sort}
        // names start at A, dates at the latest
        onSort={(sort) =>
          change({
            sort: sort === "name:desc" && !address.sort.startsWith("name") ? "name:asc" : (sort as Query["sort"]),
          })
        }
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the products.",
                reference: error instanceof ApiError ? error.requestId : undefined,
                onRetry: refetch,
                retrying: isFetching,
              }
            : undefined
        }
        empty={
          total > 0 ? (
            <EmptyState
              title="This page is empty now."
              action={<Button onClick={() => change({})}>Go to page 1</Button>}
            />
          ) : filtered ? (
            <EmptyState
              title="No products match this search or filter."
              action={
                <Button onClick={() => setAddress({ ...NO_FILTERS, q: null }, { history: "push" })}>
                  Clear search and filters
                </Button>
              }
            />
          ) : add ? (
            <EmptyState
              icon={Package}
              title="No products yet."
              description="Add the first one with its photos, sizes and prices."
              action={add}
            />
          ) : (
            <StackedEmptyState
              icon={Package}
              title="No products yet."
              description="They appear here as soon as someone adds one."
            />
          )
        }
      />
      {data && !isError && (
        <Pagination
          page={page}
          pageSize={data.pageSize}
          total={total}
          onPage={(next) => {
            change({ page: next });
            scrollTo({ top: 0 });
          }}
        />
      )}
    </>
  );
}
