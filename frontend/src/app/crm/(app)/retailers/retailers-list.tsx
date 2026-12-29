"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Store } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { cityFilter, parseAsDay } from "@/components/crm/list-filters";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getRetailers, type RetailerListItem } from "@/lib/crm-api";
import { formatDateTime, formatPhone } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { RETAILER_STATUSES, STATES, type RetailerStatus } from "@/shared/constants";
import { rememberRetailerList } from "./last-list";

export const QUEUE_NOTE = "Pending ones come first, the longest waiting on top.";

const COLUMNS: Column<RetailerListItem>[] = [
  {
    key: "businessName",
    head: "Business",
    card: "1 left",
    className: "w-full whitespace-normal",
    cell: (retailer) => (
      <span className="block max-md:wrap-anywhere">
        {retailer.businessName}
        <span className="block text-xs font-normal text-text-secondary">{retailer.contactName}</span>
      </span>
    ),
  },
  {
    key: "city",
    head: "Location",
    card: "2 left",
    className: "whitespace-normal",
    cell: (retailer) => `${retailer.city}, ${STATES[retailer.stateCode]}`,
  },
  {
    key: "mobile",
    head: "Mobile",
    card: "3 left",
    className: "md:@max-[60rem]:hidden",
    cell: (retailer) => retailer.mobile && <span className="tabular-nums">{formatPhone(retailer.mobile)}</span>,
  },
  {
    key: "panMasked",
    head: "PAN",
    card: "2 right",
    className: "md:@max-[52rem]:hidden",
    cell: (retailer) => <span className="font-mono">{retailer.panMasked}</span>,
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (retailer) => <StatusBadge status={retailer.status} />,
  },
  {
    key: "submittedAt",
    head: "Submitted",
    card: "3 right",
    cell: (retailer) => <span className="tabular-nums">{formatDateTime(retailer.submittedAt)}</span>,
  },
];

export function RetailersTable(
  props: Omit<ComponentProps<typeof DataTable<RetailerListItem>>, "label" | "columns" | "href">,
) {
  return (
    <DataTable
      {...props}
      label="Retailers"
      columns={COLUMNS}
      href={(retailer) => `/crm/retailers/view/?id=${retailer.id}`}
    />
  );
}

const STATUSES = Object.keys(RETAILER_STATUSES) as RetailerStatus[];

// The names in the address are those of the API (backend.md §8.11), so the whole query goes there as it is
const ADDRESS = {
  q: parseAsString.withDefault(""),
  status: parseAsStringLiteral(STATUSES),
  city: parseAsString,
  from: parseAsDay,
  to: parseAsDay,
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { status: null, city: null, from: null, to: null };

const filters = (cities: string[]): Filter[] => [
  {
    kind: "one",
    key: "status",
    label: "Status",
    all: "All statuses",
    options: STATUSES.map((value) => ({ value, label: RETAILER_STATUSES[value].label })),
  },
  cityFilter(cities),
  { kind: "date", key: "from", label: "Submitted from" },
  { kind: "date", key: "to", label: "Submitted to" },
];

export function RetailersList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const query = { ...address, page };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.retailers(query),
    queryFn: () => getRetailers(query),
    placeholderData: keepPreviousData,
    enabled: !!me && can("customers.view"),
  });
  const refused = error instanceof ApiError && error.code === "FORBIDDEN";

  const search = useSearchParams().toString();
  useEffect(() => rememberRetailerList(search), [search]);

  if (!can("customers.view") || refused) return <NotAllowed title="Retailers" />;

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });

  const total = data?.total ?? 0;
  return (
    <>
      <PageHeader
        title="Retailers"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        note={QUEUE_NOTE}
        toolbar={
          <FilterBar
            filters={filters(data?.cities ?? [])}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => change(NO_FILTERS)}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["retailer", "retailers"]}
          />
        }
      />
      <RetailersTable
        rows={data?.items}
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the retailers.",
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
          ) : address.q || address.status || address.city || address.from || address.to ? (
            <EmptyState
              title="No retailers match this search or filter."
              action={<Button onClick={() => change({ q: "", ...NO_FILTERS })}>Clear search and filters</Button>}
            />
          ) : (
            <StackedEmptyState
              icon={Store}
              title="No applications yet."
              description="They appear here as soon as a retailer applies."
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
