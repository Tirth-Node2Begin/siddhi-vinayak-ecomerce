"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleCheck, CircleOff, Ellipsis, Pencil, Plus, Tag } from "lucide-react";
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { ProductCounts } from "@/components/crm/product-counts";
import { ActiveBadge } from "@/components/crm/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { Menu, MenuItem } from "@/components/ui/menu";
import { Tooltip } from "@/components/ui/tooltip";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getBrands, type Brand } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { BrandFormDialog } from "./brand-form";
import { BrandStatusDialog } from "./brand-status-dialog";

/** "Test Lamps India" is TL */
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("");

const COLUMNS: Column<Brand>[] = [
  {
    key: "name",
    head: "Brand",
    sortable: true,
    card: "1 left",
    className: "w-full whitespace-normal",
    cell: ({ name, logo }) => (
      <span className="flex items-center gap-3 font-semibold">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimizer
          <img
            src={logo.url}
            alt=""
            width={40}
            height={40}
            loading="lazy"
            className="size-10 shrink-0 rounded-field bg-bg-muted object-contain"
          />
        ) : (
          <span
            aria-hidden
            className="flex size-10 shrink-0 items-center justify-center rounded-field bg-bg-selected text-text-secondary"
          >
            {initialsOf(name)}
          </span>
        )}
        <span className="min-w-0 wrap-anywhere">{name}</span>
      </span>
    ),
  },
  {
    key: "slug",
    head: "Address",
    card: "2 left",
    className: "max-md:whitespace-normal",
    cell: ({ slug }) => (
      <span className="block font-mono text-xs text-text-secondary max-md:wrap-anywhere md:max-w-64 md:truncate md:@max-[52rem]:max-w-32">
        {slug}
      </span>
    ),
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: ({ isActive }) => <ActiveBadge active={isActive} />,
  },
  {
    key: "products",
    head: "Products",
    card: "3 left",
    className: "tabular-nums",
    cell: (brand) => <ProductCounts entry={brand} filter="brand" />,
  },
];

type Action = "edit" | "status";

const actionsColumn = (onAction: (action: Action, brand: Brand) => void): Column<Brand> => ({
  key: "actions",
  head: "Actions",
  card: "3 right",
  className: "md:text-right",
  cell: (brand) => (
    <Menu
      trigger={
        <Tooltip label="More">
          <Button variant="ghost" size="icon" aria-label={`Actions for ${brand.name}`}>
            <Ellipsis aria-hidden className="size-5" />
          </Button>
        </Tooltip>
      }
    >
      <MenuItem onSelect={() => onAction("edit", brand)}>
        <Pencil aria-hidden className="size-5" />
        Edit
      </MenuItem>
      <MenuItem onSelect={() => onAction("status", brand)}>
        {brand.isActive ? <CircleOff aria-hidden className="size-5" /> : <CircleCheck aria-hidden className="size-5" />}
        {brand.isActive ? "Deactivate" : "Reactivate"}
      </MenuItem>
    </Menu>
  ),
});

type TableProps = Omit<ComponentProps<typeof DataTable<Brand>>, "label" | "columns"> & {
  /** Left out for staff who can only read */
  onAction?: (action: Action, brand: Brand) => void;
};

export function BrandsTable({ onAction, ...props }: TableProps) {
  return <DataTable {...props} label="Brands" columns={onAction ? [...COLUMNS, actionsColumn(onAction)] : COLUMNS} />;
}

const ADDRESS = {
  q: parseAsString.withDefault(""),
  status: parseAsStringLiteral(["active", "inactive"]),
  sort: parseAsStringLiteral(["name:asc", "name:desc"]).withDefault("name:asc"),
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const PAGE_SIZE = 25;
const NO_FILTERS = { status: null, page: null };

const FILTERS: Filter[] = [
  {
    kind: "one",
    key: "status",
    label: "Status",
    all: "All brands",
    options: [
      { value: "active", label: "Active" },
      { value: "inactive", label: "Inactive" },
    ],
  },
];

/** The brands with every typed word in their name or address, and with this status, in order. */
// shortcut: searches the complete list in the browser, fine for hundreds; ask the API with q and page when there are thousands
export function matchingBrands(brands: Brand[], { q, status, sort }: Pick<Query, "q" | "status" | "sort">) {
  const words = q.toLowerCase().split(/\s+/);
  const direction = sort === "name:desc" ? -1 : 1;
  return brands
    .filter(
      ({ name, slug, isActive }) =>
        (!status || isActive === (status === "active")) &&
        words.every((word) => `${name}\n${slug}`.toLowerCase().includes(word)),
    )
    .sort((a, b) => direction * a.name.localeCompare(b.name, "en", { numeric: true }));
}

type OpenDialog = { action: "add" } | { action: Action; brand: Brand };

export function BrandsList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const { data, error, isError, isFetching, refetch } = useQuery({
    queryKey: qk.crm.brands(),
    queryFn: getBrands,
    enabled: !!me && can("catalog.view"),
  });

  // The dialog gives the focus back to the button that opened it. That one can be gone: a filter no longer
  // shows the row, or the first brand took the place of the empty state.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (dialog) wasOpen.current = true;
    if (dialog || !wasOpen.current) return;
    wasOpen.current = false;
    const timer = setTimeout(() => {
      if (document.activeElement === document.body) document.querySelector("h1")?.focus();
    });
    return () => clearTimeout(timer);
  }, [dialog]);

  // the right may be gone since the login was last checked
  const refused = error instanceof ApiError && error.code === "FORBIDDEN";
  if (!can("catalog.view") || refused) return <NotAllowed title="Brands" />;

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });

  const canEdit = !!me && can("catalog.edit");
  const add = canEdit && (
    <Button variant="crm-action" onClick={() => setDialog({ action: "add" })}>
      <Plus aria-hidden className="size-4" />
      Add brand
    </Button>
  );
  const page = Math.max(1, address.page); // someone may type 0
  const matching = data && matchingBrands(data, address);
  const total = matching?.length ?? 0;
  const none = !isError && data?.length === 0;
  const close = () => setDialog(null);
  return (
    <>
      <PageHeader
        title="Brands"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        toolbar={
          <FilterBar
            filters={FILTERS}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => setAddress(NO_FILTERS, { history: "push" })}
            total={matching?.length}
            settled={!!data && !isError}
            noun={["brand", "brands"]}
            action={!none && add}
          />
        }
      />
      <BrandsTable
        rows={matching?.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
        sort={address.sort}
        onSort={(sort) => change({ sort: sort as Query["sort"] })}
        onAction={canEdit ? (action, brand) => setDialog({ action, brand }) : undefined}
        error={
          isError
            ? {
                title: "Couldn't load the brands.",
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
          ) : !none ? (
            <EmptyState
              title="No brands match this search or filter."
              action={
                <Button onClick={() => setAddress({ ...NO_FILTERS, q: null }, { history: "push" })}>
                  Clear search and filters
                </Button>
              }
            />
          ) : add ? (
            <EmptyState
              icon={Tag}
              title="No brands yet."
              description="Add the makers of the products you sell."
              action={add}
            />
          ) : (
            <StackedEmptyState
              icon={Tag}
              title="No brands yet."
              description="They appear here as soon as someone adds one."
            />
          )
        }
      />
      {matching && !isError && (
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          onPage={(next) => {
            change({ page: next });
            scrollTo({ top: 0 });
          }}
        />
      )}
      {dialog?.action === "add" && <BrandFormDialog onClose={close} />}
      {dialog?.action === "edit" && <BrandFormDialog brand={dialog.brand} onClose={close} />}
      {dialog?.action === "status" && <BrandStatusDialog brand={dialog.brand} onClose={close} />}
    </>
  );
}
