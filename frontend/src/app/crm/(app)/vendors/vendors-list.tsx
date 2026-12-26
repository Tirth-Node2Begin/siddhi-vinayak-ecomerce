"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Building2, Plus } from "lucide-react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import type { ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar } from "@/components/crm/filter-bar";
import { PageHeader } from "@/components/crm/page-header";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useDebounce } from "@/hooks/use-debounce";
import { usePermissions } from "@/hooks/use-permissions";
import { getVendors, type Vendor } from "@/lib/crm-api";
import { formatPhone } from "@/lib/format";
import { qk } from "@/lib/query-keys";

const COLUMNS: Column<Vendor>[] = [
  {
    key: "name",
    head: "Vendor",
    card: "1 left",
    className: "w-full whitespace-normal",
    cell: (vendor) => (
      <>
        {vendor.name}
        <span className="block text-xs text-text-secondary">{vendor.contactPerson}</span>
      </>
    ),
  },
  { key: "city", head: "City", card: "1 right", cell: (vendor) => vendor.city ?? "–" },
  {
    key: "mobile",
    head: "Phone",
    card: "2 left",
    cell: (vendor) =>
      vendor.mobile ? (
        <a href={`tel:${vendor.mobile}`} className="tabular-nums underline-offset-4 hover:underline">
          {formatPhone(vendor.mobile)}
        </a>
      ) : (
        "–"
      ),
  },
  { key: "email", head: "Email", className: "max-xl:hidden", cell: (vendor) => vendor.email ?? "–" },
  {
    key: "gstin",
    head: "GSTIN",
    card: "3 left",
    cell: (vendor) => (vendor.gstin ? <span className="font-mono">{vendor.gstin}</span> : "–"),
  },
];

export function VendorsTable(props: Omit<ComponentProps<typeof DataTable<Vendor>>, "label" | "columns">) {
  return <DataTable {...props} label="Vendors" columns={COLUMNS} />;
}

export function VendorsList() {
  const [q, setQ] = useQueryState("q", parseAsString.withDefault(""));
  const query = { q: useDebounce(q) };
  const { can } = usePermissions();
  const { data, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.vendors(query),
    queryFn: () => getVendors(query),
    placeholderData: keepPreviousData,
  });

  const add = can("purchases.manage") && (
    <Link href="/crm/vendors/new/" className={buttonClass({ variant: "crm-action" })}>
      <Plus aria-hidden className="size-4" />
      Add vendor
    </Link>
  );
  const none = data?.total === 0 && !q;
  return (
    <>
      <PageHeader
        title="Vendors"
        badge={data && <span className="text-2xl text-text-secondary">{data.total}</span>}
        actions={!none && add}
      />
      <FilterBar
        search="Vendor name"
        value={{ q }}
        onChange={(change) => setQ(change.q || null)}
        onClear={() => setQ(null)}
      />
      {/* shortcut: shows the first 25, add Pagination when there are more vendors */}
      <VendorsTable
        rows={data?.items}
        refetching={isPlaceholderData}
        error={isError ? { title: "Couldn't load the vendors.", onRetry: refetch, retrying: isFetching } : undefined}
        empty={
          none ? (
            <EmptyState
              icon={Building2}
              title="No vendors yet."
              description="Add the companies you buy stock from."
              action={add}
            />
          ) : (
            <EmptyState
              title="No vendors match your search."
              action={<Button onClick={() => setQ(null)}>Clear search</Button>}
            />
          )
        }
      />
    </>
  );
}
