"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Boxes } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { parseAsId, useCatalogFilters } from "@/components/crm/list-filters";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getInventory, type InventoryItem } from "@/lib/crm-api";
import { formatQuantity } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { rememberInventoryList } from "./last-list";

const COLUMNS: Column<InventoryItem>[] = [
  {
    key: "name",
    head: "Product",
    sortable: true,
    card: "1 left",
    className: "w-full whitespace-normal",
    cell: (item) => (
      <span className="block min-w-0 wrap-anywhere">
        {item.productName}
        <span className="block text-xs font-normal text-text-secondary">{item.variantLabel}</span>
        {/* in a narrow table they stand here, so the numbers have room */}
        <span className="hidden text-xs font-normal text-text-secondary md:@max-[52rem]:block">
          {item.brandName} · {item.categoryName}
        </span>
      </span>
    ),
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (item) => <StatusBadge status={item.status} />,
  },
  {
    key: "sku",
    head: "SKU",
    sortable: true,
    card: "2 left",
    className: "whitespace-normal",
    // a long one goes on in the next line
    cell: (item) => <span className="block font-mono wrap-anywhere md:w-40 md:@max-[52rem]:w-32">{item.sku}</span>,
  },
  {
    key: "stockOnHand",
    head: "On hand",
    sortable: true,
    right: true,
    card: "2 right",
    cell: (item) => formatQuantity(item.stockOnHand, item.unit),
  },
  {
    key: "brandName",
    head: "Brand",
    card: "3 left",
    className: "whitespace-normal md:@max-[52rem]:hidden",
    cell: (item) => (
      <span className="wrap-anywhere">
        {item.brandName}
        <span className="md:hidden"> · {item.categoryName}</span>
      </span>
    ),
  },
  {
    key: "categoryName",
    head: "Category",
    className: "whitespace-normal md:@max-[52rem]:hidden",
    cell: (item) => item.categoryName,
  },
  {
    key: "lowStockLevel",
    head: "Low level",
    right: true,
    card: "3 right",
    cell: (item) => (
      <>
        {/* the column has no heading on phones */}
        <span className="text-text-secondary md:hidden">Low at </span>
        {item.lowStockLevel.toLocaleString("en-IN")}
      </>
    ),
  },
];

export function InventoryTable(
  props: Omit<ComponentProps<typeof DataTable<InventoryItem>>, "label" | "columns" | "href">,
) {
  return (
    <DataTable {...props} label="Inventory" columns={COLUMNS} href={(item) => `/crm/inventory/view/?id=${item.id}`} />
  );
}

// The names in the address are those of the API (backend.md §8.9), so the whole query goes there as it is
const ADDRESS = {
  q: parseAsString.withDefault(""),
  category: parseAsId,
  brand: parseAsId,
  stock: parseAsStringLiteral(["low", "out"]),
  sort: parseAsStringLiteral([
    "name:asc",
    "name:desc",
    "sku:asc",
    "sku:desc",
    "stockOnHand:asc",
    "stockOnHand:desc",
  ]).withDefault("name:asc"),
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { category: null, brand: null, stock: null, page: null };

const STOCK_FILTER: Filter = {
  kind: "one",
  key: "stock",
  label: "Stock",
  all: "All stock",
  options: [
    { value: "low", label: "Low and out of stock" },
    { value: "out", label: "Out of stock" },
  ],
};

export function InventoryList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const enabled = !!me && can("catalog.view");
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const query = { ...address, page };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.inventory(query),
    queryFn: () => getInventory(query),
    placeholderData: keepPreviousData,
    enabled,
  });
  const filters = [STOCK_FILTER, ...useCatalogFilters(address, enabled)];

  const search = useSearchParams().toString();
  useEffect(() => rememberInventoryList(search), [search]);

  // the right may be gone since the login was last checked
  const refused = error instanceof ApiError && error.code === "FORBIDDEN";
  if (!can("catalog.view") || refused) return <NotAllowed title="Inventory" />;

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });

  const total = data?.total ?? 0;
  const filtered = !!(address.q || address.category || address.brand || address.stock);
  return (
    <>
      <PageHeader
        title="Inventory"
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
            noun={["item", "items"]}
          />
        }
      />
      <InventoryTable
        rows={data?.items}
        sort={address.sort}
        // a new column starts at A, and stock at the emptiest
        onSort={(sort) => {
          const [key] = sort.split(":");
          change({ sort: (address.sort.startsWith(`${key}:`) ? sort : `${key}:asc`) as Query["sort"] });
        }}
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the inventory.",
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
              title="No items match this search or filter."
              action={
                <Button onClick={() => setAddress({ ...NO_FILTERS, q: null }, { history: "push" })}>
                  Clear search and filters
                </Button>
              }
            />
          ) : (
            <StackedEmptyState
              icon={Boxes}
              title="No items yet."
              description="Every variant of a product appears here as soon as someone adds it."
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
