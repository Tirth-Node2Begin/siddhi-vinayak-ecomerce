"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ClipboardList, Plus } from "lucide-react";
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
import { parseAsId } from "@/components/crm/list-filters";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getPurchases, getVendor, getVendors, type PurchaseListItem } from "@/lib/crm-api";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { PURCHASE_STATUSES, type PurchaseStatus } from "@/shared/constants";
import { date } from "@/shared/schemas/common";
import { rememberPurchaseList } from "./last-list";

const COLUMNS: Column<PurchaseListItem>[] = [
  {
    key: "purchaseNumber",
    head: "Purchase",
    sortable: true,
    card: "1 left",
    // the code font has no 600, the browser would fake it
    cell: (purchase) => <span className="font-mono font-normal">{purchase.purchaseNumber}</span>,
  },
  {
    key: "vendorName",
    head: "Vendor",
    card: "2 left",
    className: "w-full whitespace-normal wrap-anywhere",
    cell: (purchase) => purchase.vendorName,
  },
  {
    key: "vendorInvoiceNumber",
    head: "Invoice",
    card: "3 left",
    className: "whitespace-normal wrap-anywhere md:min-w-36",
    cell: (purchase) => (
      <>
        {/* the column has no heading on phones */}
        <span className="md:hidden">Invoice </span>
        <span className="font-mono">{purchase.vendorInvoiceNumber}</span>
      </>
    ),
  },
  {
    key: "vendorInvoiceDate",
    head: "Invoice date",
    sortable: true,
    card: "3 right",
    cell: (purchase) => <span className="tabular-nums">{formatDate(purchase.vendorInvoiceDate)}</span>,
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (purchase) => <StatusBadge status={purchase.status} />,
  },
  {
    key: "receivedAt",
    head: "Received",
    className: "md:@max-[60rem]:hidden",
    cell: ({ receivedAt }) => receivedAt && <span className="tabular-nums">{formatDateTime(receivedAt)}</span>,
  },
  {
    key: "totalPaise",
    head: "Total",
    sortable: true,
    right: true,
    card: "2 right",
    cell: (purchase) => formatMoney(purchase.totalPaise),
  },
];

export function PurchasesTable(
  props: Omit<ComponentProps<typeof DataTable<PurchaseListItem>>, "label" | "columns" | "href">,
) {
  return (
    <DataTable
      {...props}
      label="Purchases"
      columns={COLUMNS}
      href={(purchase) => `/crm/purchases/view/?id=${purchase.id}`}
    />
  );
}

// the server refuses anything else, so a mistyped address shows the whole list instead of an error
const parseAsDay = createParser({ parse: (text) => date.safeParse(text).data ?? null, serialize: String });

const STATUSES = Object.keys(PURCHASE_STATUSES) as PurchaseStatus[];

// The names in the address are those of the API (backend.md §8.9), so the whole query goes there as it is
const ADDRESS = {
  q: parseAsString.withDefault(""),
  status: parseAsStringLiteral(STATUSES),
  vendor: parseAsId,
  from: parseAsDay,
  to: parseAsDay,
  sort: parseAsStringLiteral([
    "purchaseNumber:desc",
    "purchaseNumber:asc",
    "vendorInvoiceDate:desc",
    "vendorInvoiceDate:asc",
    "totalPaise:desc",
    "totalPaise:asc",
  ]).withDefault("purchaseNumber:desc"),
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { status: null, vendor: null, from: null, to: null, page: null };

// shortcut: the filter offers the first 100 vendors by name; give it a search when there are more
const VENDORS = { pageSize: 100 };

function useFilters(chosen: string | null, enabled: boolean): Filter[] {
  const vendors = useQuery({ queryKey: qk.crm.vendors(VENDORS), queryFn: () => getVendors(VENDORS), enabled });
  const listed = vendors.data?.items.some(({ id }) => id === chosen);
  const other = useQuery({
    queryKey: qk.crm.vendor(chosen ?? ""),
    queryFn: () => getVendor(chosen!),
    enabled: enabled && chosen !== null && listed === false,
  });
  const options = vendors.data?.items.map(({ id, name }) => ({ value: id, label: name })) ?? [];
  if (chosen && !listed) {
    const waiting = vendors.isPending || (vendors.isSuccess && other.isPending);
    options.push({ value: chosen, label: other.data?.name ?? (waiting ? "Loading…" : "Unknown") });
  }
  return [
    {
      kind: "one",
      key: "status",
      label: "Status",
      all: "All statuses",
      options: STATUSES.map((value) => ({ value, label: PURCHASE_STATUSES[value].label })),
    },
    {
      kind: "one",
      key: "vendor",
      label: "Vendor",
      all: "All vendors",
      options,
      hint: vendors.isError
        ? "Couldn't load the vendors. Reload the page to try again."
        : vendors.data && vendors.data.total > vendors.data.items.length
          ? `The first ${vendors.data.items.length}. Use the search for the others.`
          : undefined,
    },
    { kind: "date", key: "from", label: "Invoice from" },
    { kind: "date", key: "to", label: "Invoice to" },
  ];
}

export function PurchasesList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const enabled = !!me && can("purchases.view");
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const query = { ...address, page };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.purchases(query),
    queryFn: () => getPurchases(query),
    placeholderData: keepPreviousData,
    enabled,
  });
  const filters = useFilters(address.vendor, enabled);

  const search = useSearchParams().toString();
  useEffect(() => rememberPurchaseList(search), [search]);

  if (!can("purchases.view")) return <NotAllowed title="Purchases" />;

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });

  const add = !!me && can("purchases.manage") && (
    <Link href="/crm/purchases/new/" className={buttonClass({ variant: "crm-action" })}>
      <Plus aria-hidden className="size-4" />
      Add purchase
    </Link>
  );
  const total = data?.total ?? 0;
  const filtered = !!(address.q || address.status || address.vendor || address.from || address.to);
  const none = !isError && data?.total === 0 && !filtered;
  return (
    <>
      <PageHeader
        title="Purchases"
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
            noun={["purchase", "purchases"]}
            action={!none && add}
          />
        }
      />
      <PurchasesTable
        rows={data?.items}
        sort={address.sort}
        onSort={(sort) => change({ sort: sort as Query["sort"] })}
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the purchases.",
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
              title="No purchases match this search or filter."
              action={
                <Button onClick={() => setAddress({ ...NO_FILTERS, q: null }, { history: "push" })}>
                  Clear search and filters
                </Button>
              }
            />
          ) : add ? (
            <EmptyState
              icon={ClipboardList}
              title="No purchases yet."
              description="Enter a vendor's bill, and receive it when the goods are here."
              action={add}
            />
          ) : (
            <StackedEmptyState
              icon={ClipboardList}
              title="No purchases yet."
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
