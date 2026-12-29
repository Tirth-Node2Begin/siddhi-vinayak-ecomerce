"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronDown, History } from "lucide-react";
import Link from "next/link";
import {
  createParser,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
  type inferParserType,
} from "nuqs";
import type { ComponentProps } from "react";
import { ActivityRecord } from "@/components/crm/activity-record";
import {
  ACTIONS,
  actionText,
  actorText,
  fieldText,
  RECORDS,
  recordText,
  valueText,
} from "@/components/crm/activity-text";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { parseAsId } from "@/components/crm/list-filters";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { Button, buttonClass } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { getActivity, type ActivityEntry } from "@/lib/crm-api";
import { formatDateTime } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { date } from "@/shared/schemas/common";

type Change = ActivityEntry["changes"][number];

function Values({ field, before, after, hidden }: Change) {
  if (hidden) return <span className="text-text-secondary">Changed. The values are not shown here.</span>;
  const [from, to] = [valueText(field, before), valueText(field, after)];
  if (before === null) return to;
  return (
    <>
      <span className="sr-only">from </span>
      <del className="text-text-secondary">{from}</del>
      <span aria-hidden> → </span>
      <span className="sr-only"> to </span>
      <ins className="no-underline">{to}</ins>
    </>
  );
}

/** What changed, closed until someone wants to know. */
function Details({ entry }: { entry: ActivityEntry }) {
  const { changes, record } = entry;
  if (changes.length === 0) return null;
  return (
    <details className="group mt-1">
      <summary className="-ml-2 inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-field px-2 text-text-secondary transition hover:bg-bg-muted pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
        {changes.length === 1 ? "1 change" : `${changes.length} changes`}
        <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <dl className="mt-1 mb-2 flex flex-col gap-2 border-l-2 border-border pl-3">
        {changes.map((change) => (
          <div key={change.field} className="grid gap-x-4 sm:grid-cols-[11rem_1fr]">
            <dt className="text-text-secondary">{fieldText(change.field)}</dt>
            <dd className="wrap-anywhere whitespace-pre-line">
              <Values {...change} />
            </dd>
          </div>
        ))}
      </dl>
      <Link
        href={`/crm/activity/?entityType=${record.type}&entityId=${record.id}`}
        className={cn(buttonClass({ variant: "ghost" }), "-ml-2 px-2")}
      >
        Everything about this {(RECORDS[record.type]?.label ?? "record").toLowerCase()}
      </Link>
    </details>
  );
}

const COLUMNS: Column<ActivityEntry>[] = [
  {
    key: "createdAt",
    head: "Time",
    card: "2 left",
    className: "align-top md:pt-4.5",
    cell: ({ createdAt }) => (
      <time dateTime={createdAt} className="text-text-secondary tabular-nums md:text-text">
        {formatDateTime(createdAt)}
      </time>
    ),
  },
  {
    key: "actor",
    head: "Who",
    card: "1 left",
    className: "align-top font-semibold whitespace-normal wrap-anywhere md:min-w-36 md:pt-4.5",
    cell: ({ actor }) => actorText(actor),
  },
  {
    key: "action",
    head: "What",
    card: "3 left",
    className: "w-full align-top whitespace-normal max-md:col-span-2 md:pt-4.5",
    cell: (entry) => (
      <>
        <span className="mr-1.5">{actionText(entry.action)}</span>
        <ActivityRecord record={entry.record} />
        <Details entry={entry} />
      </>
    ),
  },
];

export function ActivityTable(
  props: Omit<ComponentProps<typeof DataTable<ActivityEntry>>, "label" | "columns" | "href">,
) {
  return <DataTable {...props} label="Activity log" columns={COLUMNS} />;
}

// while someone types a date, its year can be 0002 for a moment: the field keeps that, the API doesn't get it
const parseAsDay = createParser({
  parse: (text) => (/^\d{4}-\d\d-\d\d$/.test(text) ? text : null),
  serialize: String,
});
const realDay = (day: string | null) => (date.safeParse(day).success ? day : null);

const ADDRESS = {
  q: parseAsString.withDefault(""),
  staffId: parseAsId,
  entityType: parseAsStringLiteral(Object.keys(RECORDS)),
  // a UUID, or the word of a setting
  entityId: createParser({ parse: (text) => (/^[\w-]{1,40}$/.test(text) ? text : null), serialize: String }),
  action: parseAsStringLiteral(Object.keys(ACTIONS)),
  from: parseAsDay,
  to: parseAsDay,
  page: parseAsInteger.withDefault(1),
};

const NO_FILTERS = { staffId: null, entityType: null, entityId: null, action: null, from: null, to: null };

/** Who changed what, and when. Nothing here can be changed. */
export function ActivityList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const { q, staffId, entityType, entityId, action } = address;
  const page = Math.max(1, address.page); // someone may type 0
  const query = {
    ...{ q, staffId, entityType, entityId, action },
    from: realDay(address.from),
    to: realDay(address.to),
    page,
  };
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.activity(query),
    queryFn: () => getActivity(query),
    placeholderData: keepPreviousData,
    enabled: !!me && can("activity.view"),
  });

  const refused = !can("activity.view") || (error instanceof ApiError && error.code === "FORBIDDEN");
  if (refused) return <NotAllowed title="Activity log" />;

  const change = (next: Partial<inferParserType<typeof ADDRESS>>) =>
    setAddress({ page: null, ...next }, { history: "push" });

  const staff = (data?.staff ?? []).map(({ id, name }) => ({ value: id, label: name }));
  const one = data?.items.find(({ record }) => record.id === entityId)?.record;
  const filters: Filter[] = [
    {
      kind: "one",
      key: "staffId",
      label: "Who",
      all: "Everyone",
      options:
        staffId && !staff.some(({ value }) => value === staffId)
          ? [...staff, { value: staffId, label: "One staff member" }]
          : staff,
    },
    {
      kind: "one",
      key: "action",
      label: "What",
      all: "Everything",
      options: Object.entries(ACTIONS).map(([value, label]) => ({ value, label })),
    },
    {
      kind: "one",
      key: "entityType",
      label: "Type of record",
      all: "All types",
      options: Object.entries(RECORDS).map(([value, { label }]) => ({ value, label })),
    },
    // comes from "Everything about this …" and from links on other pages
    ...(entityId
      ? [
          {
            kind: "one" as const,
            key: "entityId",
            label: "Record",
            all: "All records",
            options: [{ value: entityId, label: (one && recordText(one).label) || "One record" }],
          },
        ]
      : []),
    { kind: "date", key: "from", label: "From" },
    { kind: "date", key: "to", label: "To" },
  ];
  const total = data?.total ?? 0;
  const filtered = q !== "" || Object.keys(NO_FILTERS).some((key) => address[key as keyof typeof NO_FILTERS] !== null);
  return (
    <>
      <PageHeader
        title="Activity log"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        toolbar={
          <FilterBar
            filters={filters}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => change(NO_FILTERS)}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["entry", "entries"]}
          />
        }
      />
      <ActivityTable
        rows={data?.items}
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the activity log.",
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
              title="Nothing matches this search or filter."
              action={<Button onClick={() => change({ q: "", ...NO_FILTERS })}>Clear search and filters</Button>}
            />
          ) : (
            <StackedEmptyState
              icon={History}
              title="Nothing yet."
              description="Changes and logins appear here as they happen."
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
