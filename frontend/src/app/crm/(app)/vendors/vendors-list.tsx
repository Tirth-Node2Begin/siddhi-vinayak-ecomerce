"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Building2, Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { PhoneLink } from "@/components/crm/phone-link";
import { ActiveBadge } from "@/components/crm/status-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getVendors, type Vendor } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { rememberVendorList } from "./last-list";

const COLUMNS: Column<Vendor>[] = [
  {
    key: "name",
    head: "Vendor",
    card: "1 left",
    className: "whitespace-normal wrap-anywhere md:w-1/3",
    cell: (vendor) => (
      <span className="block">
        {vendor.name}
        <span className="block text-xs font-normal text-text-secondary">{vendor.contactPerson}</span>
      </span>
    ),
  },
  {
    key: "city",
    head: "City",
    card: "2 right",
    className: "whitespace-normal wrap-anywhere md:min-w-28",
    cell: (vendor) => vendor.city ?? <span className="max-md:hidden">–</span>,
  },
  {
    key: "mobile",
    head: "Phone",
    card: "2 left",
    cell: (vendor) => (vendor.mobile ? <PhoneLink number={vendor.mobile} /> : "–"),
  },
  {
    key: "email",
    head: "Email",
    className: "whitespace-normal wrap-anywhere md:w-1/4 md:@max-[72rem]:hidden",
    cell: (vendor) => vendor.email ?? "–",
  },
  {
    key: "gstin",
    head: "GSTIN",
    card: "3 left",
    className: "max-md:whitespace-normal max-md:wrap-anywhere md:@max-[52rem]:hidden",
    cell: (vendor) =>
      vendor.gstin ? <span className="font-mono">{vendor.gstin}</span> : <span className="max-md:hidden">–</span>,
  },
  {
    key: "isActive",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (vendor) => <ActiveBadge active={vendor.isActive} />,
  },
];

export function VendorsTable(props: Omit<ComponentProps<typeof DataTable<Vendor>>, "label" | "columns" | "href">) {
  return (
    <DataTable {...props} label="Vendors" columns={COLUMNS} href={(vendor) => `/crm/vendors/view/?id=${vendor.id}`} />
  );
}

const FILTERS: Filter[] = [
  {
    kind: "one",
    key: "active",
    label: "Status",
    all: "All vendors",
    options: [
      { value: "true", label: "Active" },
      { value: "false", label: "Inactive" },
    ],
  },
];

const ADDRESS = {
  q: parseAsString.withDefault(""),
  active: parseAsStringLiteral(["true", "false"]),
  page: parseAsInteger.withDefault(1),
};

export function VendorsList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const { q, active } = address;
  const page = Math.max(1, address.page); // someone may type 0
  const query = { q, active: active === null ? undefined : active === "true", page };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.vendors(query),
    queryFn: () => getVendors(query),
    placeholderData: keepPreviousData,
    enabled: !!me && can("purchases.view"),
  });

  const search = useSearchParams().toString();
  useEffect(() => rememberVendorList(search), [search]);

  const refused = !can("purchases.view") || (error instanceof ApiError && error.code === "FORBIDDEN");
  if (refused) return <NotAllowed title="Vendors" />;

  const change = (next: Partial<inferParserType<typeof ADDRESS>>) =>
    setAddress({ page: null, ...next }, { history: "push" });

  const add = !!me && can("purchases.manage") && (
    <Link href="/crm/vendors/new/" className={buttonClass({ variant: "crm-action" })}>
      <Plus aria-hidden className="size-4" />
      Add vendor
    </Link>
  );
  const total = data?.total ?? 0;
  const filtered = q !== "" || active !== null;
  const none = !isError && data?.total === 0 && !filtered;
  return (
    <>
      <PageHeader
        title="Vendors"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        toolbar={
          <FilterBar
            filters={FILTERS}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => change({ active: null })}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["vendor", "vendors"]}
            action={!none && add}
          />
        }
      />
      <VendorsTable
        rows={data?.items}
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the vendors.",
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
              title="No vendors match this search or filter."
              action={<Button onClick={() => change({ q: "", active: null })}>Clear search and filters</Button>}
            />
          ) : add ? (
            <EmptyState
              icon={Building2}
              title="No vendors yet."
              description="Add the companies you buy stock from."
              action={add}
            />
          ) : (
            <StackedEmptyState
              icon={Building2}
              title="No vendors yet."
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
