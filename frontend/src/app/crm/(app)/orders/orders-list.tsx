"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ClipboardList } from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  createParser,
  parseAsArrayOf,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
  type inferParserType,
} from "nuqs";
import { useEffect } from "react";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { OrdersTable } from "@/components/crm/orders-table";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { getOrders } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { BUYER_TYPES, ORDER_STATUSES, PAYMENT_STATUSES } from "@/shared/constants";
import { rememberList } from "./last-list";

const keysOf = <T extends object>(map: T) => Object.keys(map) as (keyof T & string)[];

const parseAsDay = createParser({
  parse: (text) => (/^\d{4}-\d\d-\d\d$/.test(text) ? text : null),
  serialize: String,
});

// The names in the address are those of the API (backend.md §8.8), so the whole query goes there as it is
const ADDRESS = {
  q: parseAsString.withDefault(""),
  status: parseAsArrayOf(parseAsStringLiteral(keysOf(ORDER_STATUSES))).withDefault([]),
  buyerType: parseAsStringLiteral(keysOf(BUYER_TYPES)),
  paymentStatus: parseAsStringLiteral(keysOf(PAYMENT_STATUSES)),
  from: parseAsDay,
  to: parseAsDay,
  sort: parseAsStringLiteral(["createdAt:desc", "createdAt:asc", "totalPaise:desc", "totalPaise:asc"]).withDefault(
    "createdAt:desc",
  ),
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { q: null, status: null, buyerType: null, paymentStatus: null, from: null, to: null, page: null };

const FILTERS: Filter[] = [
  {
    kind: "several",
    key: "status",
    label: "Status",
    all: "All statuses",
    options: keysOf(ORDER_STATUSES).map((value) => ({ value, label: ORDER_STATUSES[value].label })),
  },
  {
    kind: "one",
    key: "buyerType",
    label: "Buyer",
    all: "All buyers",
    options: [
      { value: "CUSTOMER", label: "Customers" },
      { value: "RETAILER", label: "Retailers" },
    ],
  },
  {
    kind: "one",
    key: "paymentStatus",
    label: "Payment",
    all: "All payments",
    options: keysOf(PAYMENT_STATUSES).map((value) => ({ value, label: PAYMENT_STATUSES[value].label })),
  },
  { kind: "date", key: "from", label: "From" },
  { kind: "date", key: "to", label: "To" },
];

export function OrdersList() {
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const query = { ...address, page };
  const { data, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.orders(query),
    queryFn: () => getOrders(query),
    placeholderData: keepPreviousData,
  });

  const search = useSearchParams().toString();
  useEffect(() => rememberList(search), [search]);

  function change(next: Partial<Query>) {
    // typing doesn't fill the browser's history, every other choice can be undone with Back
    const typing = "from" in next || "to" in next;
    setAddress({ page: null, ...next }, { history: typing ? "replace" : "push" });
  }
  const clear = () => setAddress(NO_FILTERS, { history: "push" });

  const total = data?.total ?? 0;
  const filtered = keysOf(NO_FILTERS).some((key) => key !== "page" && address[key]?.length);
  return (
    <>
      <PageHeader
        title="Orders"
        badge={data && <span className="text-2xl text-text-secondary">{total}</span>}
        toolbar={
          <FilterBar
            onClearSearch={() => change({ q: "" })}
            filters={FILTERS}
            value={address}
            onChange={change}
            onClear={() => setAddress({ ...NO_FILTERS, q: address.q }, { history: "push" })}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["order", "orders"]}
          />
        }
      />
      <OrdersTable
        rows={data?.items}
        sort={address.sort}
        onSort={(sort) => change({ sort: sort as Query["sort"] })}
        refetching={isPlaceholderData}
        error={isError ? { title: "Couldn't load the orders.", onRetry: refetch, retrying: isFetching } : undefined}
        empty={
          total > 0 ? (
            <EmptyState
              title="This page is empty now."
              action={<Button onClick={() => change({})}>Go to page 1</Button>}
            />
          ) : filtered ? (
            <EmptyState
              title="No orders match this search or filter."
              action={<Button onClick={clear}>Clear search and filters</Button>}
            />
          ) : (
            <StackedEmptyState
              icon={ClipboardList}
              title="No orders yet."
              description="They appear here as soon as someone buys."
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
