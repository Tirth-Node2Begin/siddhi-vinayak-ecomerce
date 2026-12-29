"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowUpDown, ClipboardList, History, Package } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createParser, parseAsInteger, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { KeyValueList } from "@/components/crm/key-value-list";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getMovements, type InventoryItem, type StockMovement } from "@/lib/crm-api";
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { ADJUSTMENT_REASONS, MOVEMENT_TYPES, type MovementType } from "@/shared/constants";
import { date } from "@/shared/schemas/common";
import { lastInventoryList } from "../last-list";
import { AdjustDialog } from "./adjust-dialog";
import { HistorySkeleton } from "./history-skeleton";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// the same room for the finger as PhoneLink
const LINK =
  "-mx-2 -my-2 inline-flex min-h-9 max-w-[calc(100%+1rem)] items-center gap-1.5 rounded-field px-2 transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:min-h-11";

function Source({ href, number }: { href: string; number: string }) {
  return (
    <Link href={href} className={`${LINK} font-mono`}>
      <ClipboardList aria-hidden className="size-3.5 shrink-0 text-text-secondary" />
      {number}
    </Link>
  );
}

const COLUMNS: Column<StockMovement>[] = [
  {
    key: "type",
    head: "Type",
    card: "1 left",
    cell: ({ type, reason }) => (
      <>
        <span className="font-semibold">{MOVEMENT_TYPES[type]}</span>
        {reason && <span className="block text-xs text-text-secondary">{ADJUSTMENT_REASONS[reason]}</span>}
      </>
    ),
  },
  {
    key: "quantityChange",
    head: "Change",
    right: true,
    card: "1 right",
    className: "font-semibold",
    cell: ({ quantityChange }) => `${quantityChange > 0 ? "+" : ""}${quantityChange.toLocaleString("en-IN")}`,
  },
  {
    key: "createdAt",
    head: "Date",
    card: "2 left",
    cell: ({ createdAt }) => <span className="tabular-nums">{formatDateTime(createdAt)}</span>,
  },
  {
    key: "stockAfter",
    head: "Balance",
    right: true,
    card: "2 right",
    cell: ({ stockAfter }) => (
      <>
        {/* the column has no heading on phones */}
        <span className="text-text-secondary md:hidden">Balance </span>
        {stockAfter.toLocaleString("en-IN")}
      </>
    ),
  },
  {
    key: "details",
    head: "Details",
    card: "3 left",
    className: "w-full whitespace-normal max-md:col-span-2",
    cell: ({ staffName, note, order, purchase }) => (
      <div className="flex flex-col items-start gap-1 wrap-anywhere">
        {purchase && <Source href={`/crm/purchases/view/?id=${purchase.id}`} number={purchase.purchaseNumber} />}
        {order && <Source href={`/crm/orders/view/?id=${order.id}`} number={order.orderNumber} />}
        {note && <span className="whitespace-pre-line">{note}</span>}
        <span className="text-xs text-text-secondary">{staffName ?? "Buyer or system"}</span>
      </div>
    ),
  },
];

// while someone types a date, its year can be 0002 for a moment: the field keeps that, the API doesn't get it
const parseAsDay = createParser({
  parse: (text) => (/^\d{4}-\d\d-\d\d$/.test(text) ? text : null),
  serialize: String,
});
const realDay = (day: string | null) => (date.safeParse(day).success ? day : null);

// The names in the address are those of the API (backend.md §8.9)
const ADDRESS = {
  type: parseAsStringLiteral(Object.keys(MOVEMENT_TYPES) as MovementType[]),
  from: parseAsDay,
  to: parseAsDay,
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { type: null, from: null, to: null, page: null };

const FILTERS: Filter[] = [
  {
    kind: "one",
    key: "type",
    label: "Type",
    all: "All types",
    options: Object.entries(MOVEMENT_TYPES).map(([value, label]) => ({ value, label })),
  },
  { kind: "date", key: "from", label: "From" },
  { kind: "date", key: "to", label: "To" },
];

function Summary({ variant }: { variant: InventoryItem }) {
  const { costPricePaise: cost } = variant;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardTitle className="mb-4">Stock</CardTitle>
        <KeyValueList
          rows={[
            [
              "On hand",
              <span key="stock" className="text-lg/5 font-semibold">
                {formatQuantity(variant.stockOnHand, variant.unit)}
              </span>,
            ],
            ["Low-stock level", formatQuantity(variant.lowStockLevel, variant.unit)],
            // the key is only there for a role that may see it
            ["Latest cost, without GST", cost !== undefined && (cost === null ? "Not known yet" : formatMoney(cost))],
          ]}
        />
      </Card>
      <Card>
        <CardTitle className="mb-4">Product</CardTitle>
        <KeyValueList
          rows={[
            [
              "Name",
              <Link key="product" href={`/crm/products/view/?id=${variant.productId}`} className={LINK}>
                <Package aria-hidden className="size-3.5 shrink-0 text-text-secondary" />
                <span className="min-w-0">{variant.productName}</span>
              </Link>,
            ],
            ["Model", variant.modelNumber],
            ["Brand", variant.brandName],
            ["Category", variant.categoryName],
          ]}
        />
      </Card>
    </div>
  );
}

/** Where the stock of one variant came from and went, and the button that corrects it. */
export function HistoryView() {
  const id = useSearchParams().get("id") ?? "";
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const query = { type: address.type, from: realDay(address.from), to: realDay(address.to), page };
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [adjusting, setAdjusting] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const valid = UUID.test(id);
  const { data, error, isError, isFetching, refetch } = useQuery({
    queryKey: qk.crm.movements(id, query),
    queryFn: () => getMovements(id, query),
    enabled: !!me && valid && can("catalog.view"),
  });

  // another filter or page comes with the variant too: what is there stays meanwhile, also when that one fails
  const [last, setLast] = useState<typeof data>();
  if (data && data !== last) setLast(data);
  const history = data === undefined && last?.variant.id === id ? last : data;
  const variant = history?.variant;

  // the right may be gone since the login was last checked, and what was loaded before must go too
  const refused = !can("catalog.view") || (error instanceof ApiError && error.code === "FORBIDDEN");

  // several histories are often open side by side
  const name = (!refused && variant?.sku) || "Stock history";
  useEffect(() => {
    document.title = `${name} | Siddhi Vinayak CRM`;
  }, [name]);

  if (!me) return <HistorySkeleton />;
  if (refused) return <NotAllowed title="Stock history" />;

  const back = { href: lastInventoryList(), label: "Inventory" };
  const failure = isError
    ? {
        reference: error instanceof ApiError ? error.requestId : undefined,
        onRetry: () => void refetch(),
        retrying: isFetching,
      }
    : undefined;
  if (valid && history === undefined && !failure) return <HistorySkeleton />;
  if (!history || !variant) {
    return (
      <>
        <PageHeader back={back} title="Stock history" />
        <Card>
          {failure ? (
            <LoadError title="Couldn't load this history." {...failure} />
          ) : (
            <EmptyState
              title={valid ? "This item doesn't exist." : "This link doesn't lead to an item."}
              description={valid ? "It may have been removed." : "Part of it may be missing."}
              action={
                <Link href="/crm/inventory/" className={buttonClass()}>
                  All inventory
                </Link>
              }
            />
          )}
        </Card>
      </>
    );
  }

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });
  const clear = () => setAddress(NO_FILTERS, { history: "push" });
  const filtered = !!(address.type || address.from || address.to);
  const mayAdjust = can("stock.adjust");
  return (
    <>
      <PageHeader
        back={back}
        title={variant.sku}
        badge={<StatusBadge status={variant.status} />}
        note={`${variant.productName} · ${variant.variantLabel}`}
        toolbar={
          <FilterBar
            filters={FILTERS}
            // the search of this page is the one for the whole CRM, so there is never a text to clear
            value={{ q: "", ...address }}
            onChange={change}
            onClearSearch={() => {}}
            onClear={clear}
            total={history.total}
            settled={data !== undefined && !isError}
            noun={["movement", "movements"]}
            action={
              mayAdjust && (
                <Button
                  variant="crm-action"
                  onClick={() => {
                    void refetch(); // the new balance is worked out from the latest stock
                    setAdjusting(true);
                  }}
                >
                  <ArrowUpDown aria-hidden className="size-4" />
                  Adjust stock
                </Button>
              )
            }
          />
        }
      />
      <div className="flex flex-col gap-4">
        <Summary variant={variant} />
        <div ref={top} className="scroll-mt-20">
          <DataTable
            label="Stock history"
            columns={COLUMNS}
            rows={history.items}
            heading={
              <CardTitle>
                History <span className="font-normal text-text-secondary">{history.total.toLocaleString("en-IN")}</span>
              </CardTitle>
            }
            refetching={data === undefined}
            // a failed refresh leaves the movements that are already there
            error={failure && data === undefined ? { title: "Couldn't load the history.", ...failure } : undefined}
            empty={
              history.total > 0 ? (
                <EmptyState
                  title="This page is empty now."
                  action={<Button onClick={() => change({})}>Go to page 1</Button>}
                />
              ) : filtered ? (
                <EmptyState
                  title="No movements match these filters."
                  action={<Button onClick={clear}>Clear filters</Button>}
                />
              ) : (
                <StackedEmptyState
                  icon={History}
                  title="No movements yet."
                  description="Purchases, orders and adjustments appear here."
                />
              )
            }
          />
          {!(failure && data === undefined) && (
            <Pagination
              page={page}
              pageSize={history.pageSize}
              total={history.total}
              onPage={(next) => {
                change({ page: next });
                top.current?.scrollIntoView();
              }}
            />
          )}
        </div>
      </div>
      {adjusting && mayAdjust && <AdjustDialog key={id} variant={variant} onClose={() => setAdjusting(false)} />}
    </>
  );
}
