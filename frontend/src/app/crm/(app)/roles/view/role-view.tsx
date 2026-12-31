"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, Lock } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getRole, type Role } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { Section } from "../../products/editor/parts";
import { lastRoleList } from "../last-list";
import { MODULES } from "../role-fields";
import { RoleEditor } from "./role-editor";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function RoleSkeleton() {
  return (
    <>
      <PageHeader
        back={{ href: lastRoleList(), label: "Roles" }}
        title="Role"
        note={<Skeleton className="h-6 w-48" />}
      />
      <div aria-busy className="flex flex-col gap-4">
        <Card className="h-56">
          <Skeleton className="h-5 w-24" />
        </Card>
        <Card className="h-96">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}

function whyLocked({ isSystem, canAssign }: Role) {
  if (isSystem) {
    return "Nobody can change the Owner role. It always has every permission, so there is always someone who can manage the CRM.";
  }
  // may give it, but not change it: only the own role is like that
  return canAssign
    ? "You have this role yourself, so you can't change it. Ask the owner."
    : "This role has permissions you don't have, so you can't change it. Ask the owner.";
}

function LockedRole({ role }: { role: Role }) {
  const modules = MODULES.map(({ name, permissions }) => ({
    name,
    permissions: permissions.filter(({ key }) => role.permissionKeys.includes(key)),
  })).filter(({ permissions }) => permissions.length > 0);
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="flex items-start gap-2">
          <Lock aria-hidden className="mt-0.5 size-5 shrink-0" />
          {whyLocked(role)}
        </p>
      </Card>
      <Section title="Permissions" note={role.description ?? undefined}>
        <div className="grid gap-x-10 gap-y-6 @2xl:grid-cols-2">
          {modules.map(({ name, permissions }) => (
            <section key={name} aria-label={name}>
              <h3 className="mb-2 text-sm font-semibold">{name}</h3>
              <ul className="flex flex-col gap-3">
                {permissions.map(({ key, label, description }) => (
                  <li key={key} className="flex items-start gap-3">
                    <Check aria-hidden className="mt-0.5 size-5 shrink-0" />
                    <span>
                      {label}
                      <span className="block text-sm text-text-muted">{description}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Section>
    </div>
  );
}

function staffNote({ staffCount, activeStaffCount }: Role) {
  if (staffCount === 0) return "Nobody has this role.";
  const active = `${activeStaffCount.toLocaleString("en-IN")} active staff`;
  return staffCount === activeStaffCount
    ? active
    : `${active}, ${(staffCount - activeStaffCount).toLocaleString("en-IN")} deactivated`;
}

export function RoleView() {
  const id = useSearchParams().get("id") ?? "";
  const { data: me } = useMe();
  const { can } = usePermissions();
  const valid = UUID.test(id);
  const {
    data: role,
    error,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: qk.crm.role(id),
    queryFn: () => getRole(id),
    enabled: !!me && valid && can("staff.manage"),
  });
  const refused = !can("staff.manage") || (error instanceof ApiError && error.code === "FORBIDDEN");

  const name = (!refused && role?.name) || "Role";
  useEffect(() => {
    document.title = `${name} | Siddhi Vinayak CRM`;
  }, [name]);

  if (!me) return <RoleSkeleton />;
  if (refused) return <NotAllowed title="Role" />;
  if (role) {
    return (
      <>
        <PageHeader
          back={{ href: lastRoleList(), label: "Roles" }}
          title={role.name}
          badge={!role.canEdit && <Badge tone="neutral">Locked</Badge>}
          note={staffNote(role)}
        />
        {role.canEdit ? <RoleEditor key={role.id} role={role} /> : <LockedRole role={role} />}
      </>
    );
  }
  if (valid && role === undefined && !isError) return <RoleSkeleton />;
  return (
    <>
      <PageHeader back={{ href: lastRoleList(), label: "Roles" }} title="Role" />
      <Card>
        {valid && isError ? (
          <LoadError
            title="Couldn't load this role."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={refetch}
            retrying={isFetching}
          />
        ) : (
          <EmptyState
            title={valid ? "This role doesn't exist." : "This link doesn't lead to a role."}
            description={valid ? "Someone may have deleted it." : "Part of it may be missing."}
            action={
              <Link href="/crm/roles/" className={buttonClass()}>
                All roles
              </Link>
            }
          />
        )}
      </Card>
    </>
  );
}
