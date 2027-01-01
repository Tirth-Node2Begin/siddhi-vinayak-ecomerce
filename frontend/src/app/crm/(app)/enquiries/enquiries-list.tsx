"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { PhoneLink } from "@/components/crm/phone-link";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getEnquiries, type EnquiryListItem } from "@/lib/crm-api";
import { formatDateTime } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { ENQUIRY_KINDS, ENQUIRY_STATUSES, type EnquiryKind, type EnquiryStatus } from "@/shared/constants";
import { rememberEnquiryList } from "./last-list";

const COLUMNS: Column<EnquiryListItem>[] = [
  {
    key: "enquiryNumber",
    head: "Enquiry",
    card: "2 left",
    // the code font has no 600, the browser would fake it
    cell: (enquiry) => <span className="font-mono font-normal">{enquiry.enquiryNumber}</span>,
  },
  {
    key: "name",
    head: "From",
    card: "1 left",
    className: "whitespace-normal wrap-anywhere md:w-1/4",
    cell: (enquiry) => enquiry.name,
  },
  {
    key: "mobile",
    head: "Phone",
    card: "3 left",
    className: "md:@max-[52rem]:hidden",
    cell: (enquiry) => <PhoneLink number={enquiry.mobile} />,
  },
  {
    key: "about",
    head: "About",
    className: "whitespace-normal wrap-anywhere md:w-1/3",
    cell: (enquiry) => [enquiry.productName ?? ENQUIRY_KINDS.MESSAGE, enquiry.variantLabel].filter(Boolean).join(" · "),
  },
  {
    key: "assignedTo",
    head: "Given to",
    className: "whitespace-normal wrap-anywhere md:@max-[72rem]:hidden",
    cell: (enquiry) => enquiry.assignedTo ?? "–",
  },
  {
    key: "createdAt",
    head: "Received",
    card: "2 right",
    className: "md:@max-[64rem]:hidden",
    cell: (enquiry) => <span className="tabular-nums">{formatDateTime(enquiry.createdAt)}</span>,
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (enquiry) => <StatusBadge status={enquiry.status} />,
  },
];

export function EnquiriesTable(
  props: Omit<ComponentProps<typeof DataTable<EnquiryListItem>>, "label" | "columns" | "href">,
) {
  return (
    <DataTable
      {...props}
      label="Enquiries"
      columns={COLUMNS}
      href={(enquiry) => `/crm/enquiries/view/?id=${enquiry.id}`}
    />
  );
}

const FILTERS: Filter[] = [
  {
    kind: "one",
    key: "status",
    label: "Status",
    all: "All statuses",
    options: Object.entries(ENQUIRY_STATUSES).map(([value, { label }]) => ({ value, label })),
  },
  {
    kind: "one",
    key: "kind",
    label: "Kind",
    all: "All kinds",
    options: Object.entries(ENQUIRY_KINDS).map(([value, label]) => ({ value, label })),
  },
];

const ADDRESS = {
  q: parseAsString.withDefault(""),
  status: parseAsStringLiteral(Object.keys(ENQUIRY_STATUSES) as EnquiryStatus[]),
  kind: parseAsStringLiteral(Object.keys(ENQUIRY_KINDS) as EnquiryKind[]),
  page: parseAsInteger.withDefault(1),
};

export function EnquiriesList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const { q, status, kind } = address;
  const page = Math.max(1, address.page); // someone may type 0
  const query = { q, status, kind, page };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.enquiries(query),
    queryFn: () => getEnquiries(query),
    placeholderData: keepPreviousData,
    enabled: !!me && can("enquiries.view"),
  });

  const search = useSearchParams().toString();
  useEffect(() => rememberEnquiryList(search), [search]);

  if (!can("enquiries.view") || (error instanceof ApiError && error.code === "FORBIDDEN")) {
    return <NotAllowed title="Enquiries" />;
  }

  const change = (next: Partial<inferParserType<typeof ADDRESS>>) =>
    setAddress({ page: null, ...next }, { history: "push" });
  const total = data?.total ?? 0;
  return (
    <>
      <PageHeader
        title="Enquiries"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        toolbar={
          <FilterBar
            filters={FILTERS}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => change({ status: null, kind: null })}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["enquiry", "enquiries"]}
          />
        }
      />
      <EnquiriesTable
        rows={data?.items}
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the enquiries.",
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
          ) : q !== "" || status !== null || kind !== null ? (
            <EmptyState
              title="No enquiries match this search or filter."
              action={
                <Button onClick={() => change({ q: "", status: null, kind: null })}>Clear search and filters</Button>
              }
            />
          ) : (
            <StackedEmptyState
              icon={MessageSquare}
              title="No enquiries yet."
              description="Messages and quote requests from the website appear here."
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
