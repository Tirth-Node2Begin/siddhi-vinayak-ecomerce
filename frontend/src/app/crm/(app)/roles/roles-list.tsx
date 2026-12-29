"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryStates, type inferParserType } from "nuqs";
import { useEffect, useState, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getRoles, type Role } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { PERMISSIONS } from "@/shared/permissions";
import { AddRole } from "./add-role";
import { rememberRoleList } from "./last-list";

const COLUMNS: Column<Role>[] = [
  {
    key: "name",
    head: "Role",
    card: "1 left",
    className: "w-full whitespace-normal wrap-anywhere",
    cell: ({ name, description, isSystem }) => (
      <span className="block">
        {name} {isSystem && <Badge tone="neutral">Locked</Badge>}
        <span className="block text-xs font-normal text-text-secondary">{description}</span>
      </span>
    ),
  },
  {
    key: "permissions",
    head: "Permissions",
    card: "2 left",
    className: "tabular-nums",
    cell: ({ permissionKeys }) =>
      permissionKeys.length === PERMISSIONS.length
        ? "All permissions"
        : `${permissionKeys.length} of ${PERMISSIONS.length} permissions`,
  },
  {
    key: "staff",
    head: "Staff",
    card: "2 right",
    className: "tabular-nums",
    cell: ({ staffCount, activeStaffCount }) => (
      <>
        {activeStaffCount.toLocaleString("en-IN")} active
        {staffCount > activeStaffCount && (
          <span className="block text-xs text-text-secondary">
            {(staffCount - activeStaffCount).toLocaleString("en-IN")} deactivated
          </span>
        )}
      </>
    ),
  },
];

export function RolesTable(props: Omit<ComponentProps<typeof DataTable<Role>>, "label" | "columns" | "href">) {
  return <DataTable {...props} label="Roles" columns={COLUMNS} href={(role) => `/crm/roles/view/?id=${role.id}`} />;
}

const FILTERS: Filter[] = [
  {
    kind: "one",
    key: "staff",
    label: "Staff",
    all: "All roles",
    options: [
      { value: "some", label: "Somebody has it" },
      { value: "none", label: "Nobody has it" },
    ],
  },
];

const ADDRESS = { q: parseAsString.withDefault(""), staff: parseAsStringLiteral(["some", "none"]) };
type Query = inferParserType<typeof ADDRESS>;

/** The roles with every typed word in their name, description or permissions. */
// shortcut: searches and shows the complete list in the browser, fine for dozens; add pages when there are hundreds
export function matchingRoles(roles: Role[], { q, staff }: Query) {
  const words = q.toLowerCase().split(/\s+/);
  return roles.filter(({ name, description, permissionKeys, staffCount }) => {
    const labels = PERMISSIONS.filter(({ key }) => permissionKeys.includes(key)).map(({ label }) => label);
    const text = [name, description, ...labels].join("\n").toLowerCase();
    return (!staff || staffCount > 0 === (staff === "some")) && words.every((word) => text.includes(word));
  });
}

export function RolesList() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const [adding, setAdding] = useState(false);
  const { data, error, isError, isFetching, refetch } = useQuery({
    queryKey: qk.crm.roles(),
    queryFn: getRoles,
    enabled: !!me && can("staff.manage"),
  });

  const search = useSearchParams().toString();
  useEffect(() => rememberRoleList(search), [search]);

  const refused = !can("staff.manage") || (error instanceof ApiError && error.code === "FORBIDDEN");
  if (refused) return <NotAllowed title="Roles" />;

  const change = (next: Partial<Query>) => setAddress(next, { history: "push" });
  const matching = data && matchingRoles(data, address);
  return (
    <>
      <PageHeader
        title="Roles"
        badge={matching && <span className="text-2xl text-text-secondary">{matching.length}</span>}
        toolbar={
          <FilterBar
            filters={FILTERS}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => change({ staff: null })}
            total={matching?.length}
            settled={!!data && !isError}
            noun={["role", "roles"]}
            action={
              me && (
                <Button variant="crm-action" onClick={() => setAdding(true)}>
                  <Plus aria-hidden className="size-4" />
                  Add role
                </Button>
              )
            }
          />
        }
      />
      <RolesTable
        rows={matching}
        error={
          isError
            ? {
                title: "Couldn't load the roles.",
                reference: error instanceof ApiError ? error.requestId : undefined,
                onRetry: refetch,
                retrying: isFetching,
              }
            : undefined
        }
        empty={
          // the Owner role is always there, so without a search or filter there is something to show
          <EmptyState
            title="No roles match this search or filter."
            action={<Button onClick={() => change({ q: "", staff: null })}>Clear search and filters</Button>}
          />
        }
      />
      {adding && <AddRole onClose={() => setAdding(false)} />}
    </>
  );
}
