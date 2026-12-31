"use client";

import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { KeyValueList } from "@/components/crm/key-value-list";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { PhoneLink } from "@/components/crm/phone-link";
import { RecentActivity } from "@/components/crm/recent-activity";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getStaffMember, type StaffMember } from "@/lib/crm-api";
import { formatDateInSentence } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { lastStaffList } from "../last-list";
import { StaffFormDialog } from "../staff-form-dialog";
import { TemporaryPasswordDialog } from "../temporary-password-dialog";
import { StaffActionDialog, type StaffAction } from "./staff-action-dialog";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const BACK = () => ({ href: lastStaffList(), label: "Staff" });

export function StaffSkeleton() {
  return (
    <>
      <PageHeader
        back={BACK()}
        title="Staff member"
        badge={<Skeleton className="h-6 w-20" />}
        note={<Skeleton className="h-6 w-48" />}
      />
      <div aria-busy className="grid items-start gap-4 lg:grid-cols-2">
        <Card className="h-52">
          <Skeleton className="h-5 w-24" />
        </Card>
        <Card className="h-52">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}

function Member({ member, isSelf }: { member: StaffMember; isSelf: boolean }) {
  const [dialog, setDialog] = useState<"edit" | StaffAction>();
  // only here, never in a cache or the address: closing the dialog throws it away
  const [password, setPassword] = useState<string>();
  const resetButton = useRef<HTMLButtonElement>(null);
  const { name, email, mobile, role, state, canManage } = member;
  const active = state !== "DEACTIVATED";
  const close = () => setDialog(undefined);
  return (
    <>
      <PageHeader
        back={BACK()}
        title={name}
        badge={<StatusBadge status={state} />}
        note={`Added ${formatDateInSentence(member.createdAt)}`}
        actions={
          canManage && (
            <>
              {!isSelf && (
                <Button onClick={() => setDialog(active ? "deactivate" : "reactivate")}>
                  {active ? "Deactivate" : "Reactivate"}
                </Button>
              )}
              <Button variant="crm-action" onClick={() => setDialog("edit")}>
                Edit
              </Button>
            </>
          )
        }
      />
      {!canManage && (
        <p className="mb-4 rounded-card bg-bg p-4 text-sm on-card">
          {role.isSystem
            ? "Only an Owner can change this account."
            : "This person has permissions you don't have. Only someone who has them all can change this account."}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle className="mb-4">Details</CardTitle>
          <KeyValueList
            rows={[
              [
                "Email",
                // the same room for the finger as PhoneLink
                <a
                  key="email"
                  href={`mailto:${email}`}
                  className="-mx-2 -my-2 inline-flex min-h-9 items-center gap-1.5 rounded-field px-2 transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:min-h-11"
                >
                  <Mail aria-hidden className="size-3.5 shrink-0 text-text-secondary" />
                  <span className="min-w-0 wrap-anywhere">{email}</span>
                </a>,
              ],
              ["Phone", mobile ? <PhoneLink number={mobile} /> : "Not given"],
              [
                "Role",
                <Link
                  key="role"
                  href={`/crm/roles/view/?id=${role.id}`}
                  className="-mx-2 -my-2 inline-flex min-h-9 items-center rounded-field px-2 underline underline-offset-2 transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:min-h-11"
                >
                  {role.name}
                </Link>,
              ],
            ]}
          />
        </Card>
        <Card>
          <CardTitle className="mb-4">Login</CardTitle>
          <KeyValueList
            rows={[
              ["Last sign-in", member.lastLoginAt ? formatDateInSentence(member.lastLoginAt) : "Never"],
              ["Password", member.mustChangePassword ? "Temporary. Must be changed at the next login" : "Their own"],
              ["Locked until", member.lockedUntil && formatDateInSentence(member.lockedUntil)],
              ["Deactivated", member.deactivatedAt && formatDateInSentence(member.deactivatedAt)],
            ]}
          />
          {state === "LOCKED" && (
            <p className="mt-4 rounded-field bg-bg-muted p-3 text-sm">
              Too many wrong passwords. The lock ends by itself, and resetting the password ends it at once.
            </p>
          )}
          {isSelf ? (
            <Link href="/crm/account/" className={`${buttonClass()} mt-4`}>
              Change password
            </Link>
          ) : (
            canManage && (
              <Button ref={resetButton} className="mt-4" onClick={() => setDialog("reset")}>
                Reset password
              </Button>
            )
          )}
        </Card>
        <div className="min-w-0 lg:col-span-2">
          <RecentActivity query={{ staffId: member.id }} />
        </div>
      </div>
      {dialog === "edit" && <StaffFormDialog member={member} onClose={close} />}
      {dialog && dialog !== "edit" && (
        <StaffActionDialog member={member} action={dialog} onClose={close} onPassword={setPassword} />
      )}
      {password !== undefined && (
        <TemporaryPasswordDialog
          name={name}
          email={email}
          password={password}
          onClose={() => setPassword(undefined)}
          returnTo={resetButton}
        />
      )}
    </>
  );
}

export function StaffView() {
  const id = useSearchParams().get("id") ?? "";
  const { data: me } = useMe();
  const { can } = usePermissions();
  const valid = UUID.test(id);
  const {
    data: member,
    error,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: qk.crm.staffMember(id),
    queryFn: () => getStaffMember(id),
    enabled: !!me && valid && can("staff.manage"),
  });
  const refused = !can("staff.manage") || (error instanceof ApiError && error.code === "FORBIDDEN");

  const name = (!refused && member?.name) || "Staff member";
  useEffect(() => {
    document.title = `${name} | Siddhi Vinayak CRM`;
  }, [name]);

  if (!me) return <StaffSkeleton />;
  if (refused) return <NotAllowed title="Staff member" />;
  if (member) return <Member key={member.id} member={member} isSelf={member.id === me.id} />;
  if (valid && member === undefined && !isError) return <StaffSkeleton />;
  return (
    <>
      <PageHeader back={BACK()} title="Staff member" />
      <Card>
        {valid && isError ? (
          <LoadError
            title="Couldn't load this staff member."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={refetch}
            retrying={isFetching}
          />
        ) : (
          <EmptyState
            title={valid ? "This staff member doesn't exist." : "This link doesn't lead to a staff member."}
            description={valid ? "The address may be wrong." : "Part of it may be missing."}
            action={
              <Link href="/crm/staff/" className={buttonClass()}>
                All staff
              </Link>
            }
          />
        )}
      </Card>
    </>
  );
}
