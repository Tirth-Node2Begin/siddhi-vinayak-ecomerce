"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { parseAsId } from "@/components/crm/list-filters";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getRoles, getStaff, type StaffMember } from "@/lib/crm-api";
import { formatDateTime } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { STAFF_STATES, type StaffState } from "@/shared/constants";
import { rememberStaffList } from "./last-list";
import { StaffFormDialog } from "./staff-form-dialog";
import { TemporaryPasswordDialog, type TemporaryPassword } from "./temporary-password-dialog";

const COLUMNS: Column<StaffMember>[] = [
  {
    key: "name",
    head: "Name",
    card: "1 left",
    className: "w-full whitespace-normal wrap-anywhere",
    cell: (member) => (
      <span className="block">
        {member.name}
        <span className="block text-xs font-normal text-text-secondary">{member.email}</span>
      </span>
    ),
  },
  {
    key: "role",
    head: "Role",
    card: "2 left",
    className: "whitespace-normal wrap-anywhere md:min-w-32",
    cell: (member) => member.role.name,
  },
  {
    key: "lastLoginAt",
    head: "Last sign-in",
    card: "3 left",
    cell: (member) => (
      <>
        <span className="text-text-secondary md:hidden">Last sign-in: </span>
        <span className="tabular-nums">{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "Never"}</span>
      </>
    ),
  },
  {
    key: "state",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (member) => (
      <>
        <StatusBadge status={member.state} />
        {member.mustChangePassword && (
          <span className="mt-1 block text-xs text-text-secondary">Must change password</span>
        )}
      </>
    ),
  },
];

export function StaffTable(props: Omit<ComponentProps<typeof DataTable<StaffMember>>, "label" | "columns" | "href">) {
  return <DataTable {...props} label="Staff" columns={COLUMNS} href={(member) => `/crm/staff/view/?id=${member.id}`} />;
}

const STATES = Object.keys(STAFF_STATES) as StaffState[];

const ADDRESS = {
  q: parseAsString.withDefault(""),
  state: parseAsStringLiteral(STATES),
  roleId: parseAsId,
  page: parseAsInteger.withDefault(1),
};

export function StaffList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const [adding, setAdding] = useState(false);
  // only here, never in a cache or the address: closing the dialog throws it away
  const [temporary, setTemporary] = useState<TemporaryPassword>();
  const addButton = useRef<HTMLButtonElement>(null);
  const { q, state, roleId } = address;
  const page = Math.max(1, address.page); // someone may type 0
  const query = { q, state, roleId, page };
  const enabled = !!me && can("staff.manage");
  const { data, error, isError, isFetching, isPlaceholderData, refetch } = useQuery({
    queryKey: qk.crm.staff(query),
    queryFn: () => getStaff(query),
    placeholderData: keepPreviousData,
    enabled,
  });
  const roles = useQuery({ queryKey: qk.crm.roles(), queryFn: getRoles, enabled });

  const search = useSearchParams().toString();
  useEffect(() => rememberStaffList(search), [search]);

  const refused = !can("staff.manage") || (error instanceof ApiError && error.code === "FORBIDDEN");
  if (refused) return <NotAllowed title="Staff" />;

  const change = (next: Partial<inferParserType<typeof ADDRESS>>) =>
    setAddress({ page: null, ...next }, { history: "push" });

  const roleOptions = (roles.data ?? []).map(({ id, name }) => ({ value: id, label: name }));
  if (roleId && !roleOptions.some(({ value }) => value === roleId)) {
    roleOptions.push({ value: roleId, label: roles.isPending ? "Loading…" : "Unknown" }); // or its chip shows the ID
  }
  const filters: Filter[] = [
    {
      kind: "one",
      key: "state",
      label: "Status",
      all: "All statuses",
      options: STATES.map((value) => ({ value, label: STAFF_STATES[value].label })),
    },
    {
      kind: "one",
      key: "roleId",
      label: "Role",
      all: "All roles",
      options: roleOptions,
      hint: roles.isError ? "Couldn't load the roles. Reload the page to try again." : undefined,
    },
  ];
  const total = data?.total ?? 0;
  return (
    <>
      <PageHeader
        title="Staff"
        badge={data && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>}
        toolbar={
          <FilterBar
            filters={filters}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => change({ state: null, roleId: null })}
            total={data?.total}
            settled={!!data && !isPlaceholderData && !isError}
            noun={["person", "people"]}
            action={
              me && (
                <Button ref={addButton} variant="crm-action" onClick={() => setAdding(true)}>
                  <Plus aria-hidden className="size-4" />
                  Add staff
                </Button>
              )
            }
          />
        }
      />
      <StaffTable
        rows={data?.items}
        refetching={isPlaceholderData}
        error={
          isError
            ? {
                title: "Couldn't load the staff.",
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
          ) : (
            // never without a search or filter: whoever is looking is in the list
            <EmptyState
              title="Nobody matches this search or filter."
              action={
                <Button onClick={() => change({ q: "", state: null, roleId: null })}>Clear search and filters</Button>
              }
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
      {adding && <StaffFormDialog onClose={() => setAdding(false)} onAdded={setTemporary} />}
      {temporary && (
        <TemporaryPasswordDialog {...temporary} onClose={() => setTemporary(undefined)} returnTo={addButton} />
      )}
    </>
  );
}
