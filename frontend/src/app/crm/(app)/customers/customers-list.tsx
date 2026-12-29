"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { cityFilter, parseAsDay } from "@/components/crm/list-filters";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getCustomers, type CustomerListItem } from "@/lib/crm-api";
import { formatDate, formatPhone } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { BUYER_TYPES } from "@/shared/constants";
import { DisabledBadge } from "./customer-badges";
import { rememberCustomerList } from "./last-list";

const COLUMNS: Column<CustomerListItem>[] = [
  {
    // the person first, also for a retailer: the list is sorted by that name, and it is who is on the phone
    key: "name",
    head: "Name",
    sortable: true,
    card: "1 left",
    className: "w-full whitespace-normal max-md:wrap-anywhere",
    cell: (customer) => (
      <>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {customer.name}
          {customer.accountStatus === "DISABLED" && <DisabledBadge />}
        </span>
        {customer.businessName && (
          <span className="block text-xs font-normal text-text-secondary">{customer.businessName}</span>
        )}
      </>
    ),
  },
  {
    key: "type",
    head: "Type",
    card: "1 right",
    cell: (customer) => BUYER_TYPES[customer.type],
  },
  {
    key: "contact",
    head: "Contact",
    card: "2 left",
    className: "max-md:whitespace-normal",
    cell: (customer) => (
      <>
        {customer.mobile && <span className="block tabular-nums">{formatPhone(customer.mobile)}</span>}
        <span className="block text-xs text-text-secondary max-md:wrap-anywhere md:max-w-56 md:truncate">
          {customer.email}
        </span>
      </>
    ),
  },
  {
    key: "city",
    head: "City",
    card: "3 left",
    className: "max-md:whitespace-normal md:@max-[52rem]:hidden",
    cell: (customer) => customer.city ?? "–",
  },
  {
    key: "createdAt",
    head: "Joined",
    sortable: true,
    card: "3 right",
    cell: (customer) => <span className="tabular-nums">{formatDate(customer.createdAt)}</span>,
  },
  {
    key: "orderCount",
    head: "Orders",
    sortable: true,
    right: true,
    card: "2 right",
    cell: (customer) => (
      <>
        {customer.orderCount.toLocaleString("en-IN")}
        {/* the column has no heading on phones */}
        <span className="md:hidden"> {customer.orderCount === 1 ? "order" : "orders"}</span>
      </>
    ),
  },
];

export function CustomersTable(
  props: Omit<ComponentProps<typeof DataTable<CustomerListItem>>, "label" | "columns" | "href">,
) {
  return (
    <DataTable
      {...props}
      label="Customers"
      columns={COLUMNS}
      href={(customer) => `/crm/customers/view/?id=${customer.id}`}
    />
  );
}

// The names in the address are those of the API (backend.md §8.11), so the whole query goes there as it is
const ADDRESS = {
  q: parseAsString.withDefault(""),
  type: parseAsStringLiteral(["CUSTOMER", "RETAILER"]),
  city: parseAsString,
  from: parseAsDay,
  to: parseAsDay,
  minOrders: parseAsInteger,
  maxOrders: parseAsInteger,
  sort: parseAsStringLiteral([
    "createdAt:desc",
    "createdAt:asc",
    "name:asc",
    "name:desc",
    "orderCount:desc",
    "orderCount:asc",
  ]).withDefault("createdAt:desc"),
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { type: null, city: null, from: null, to: null, minOrders: null, maxOrders: null, page: null };

const filters = (cities: string[], maxOrderCount: number): Filter[] => [
  {
    kind: "one",
    key: "type",
    label: "Type",
    all: "All customers",
    options: [
      { value: "CUSTOMER", label: BUYER_TYPES.CUSTOMER },
      { value: "RETAILER", label: BUYER_TYPES.RETAILER },
    ],
  },
  cityFilter(cities),
  { kind: "range", key: "minOrders", endKey: "maxOrders", label: "Orders", max: maxOrderCount },
  { kind: "date", key: "from", label: "Joined from" },
  { kind: "date", key: "to", label: "Joined to" },
];

export function CustomersList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const query = { ...address, page };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.customers(query),
    queryFn: () => getCustomers(query),
    placeholderData: keepPreviousData,
    enabled: !!me && can("customers.view"),
  });

  const search = useSearchParams().toString();
  useEffect(() => rememberCustomerList(search), [search]);

  // the right may be gone since the login was last checked
  const refused = error instanceof ApiError && error.code === "FORBIDDEN";
  if (!can("customers.view") || refused) return <NotAllowed title="Customers" />;

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });

  const total = data?.total ?? 0;
  const filtered =
    !!(address.q || address.type || address.city || address.from || address.to) ||
    address.minOrders !== null ||
    address.maxOrders !== null;
  return (
    <>
      <PageHeader
        title="Customers"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        toolbar={
          <FilterBar
            filters={filters(data?.cities ?? [], data?.maxOrderCount ?? 0)}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => setAddress(NO_FILTERS, { history: "push" })}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["customer", "customers"]}
          />
        }
      />
      <CustomersTable
        rows={data?.items}
        sort={address.sort}
        // names start at A, dates at the latest, orders at the most
        onSort={(sort) =>
          change({
            sort: sort === "name:desc" && !address.sort.startsWith("name") ? "name:asc" : (sort as Query["sort"]),
          })
        }
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the customers.",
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
              title="No customers match this search or filter."
              action={
                <Button onClick={() => setAddress({ ...NO_FILTERS, q: null }, { history: "push" })}>
                  Clear search and filters
                </Button>
              }
            />
          ) : (
            <StackedEmptyState
              icon={Users}
              title="No customers yet."
              description="They appear here as soon as someone signs up."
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
