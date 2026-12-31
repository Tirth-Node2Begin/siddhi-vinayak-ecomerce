"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { LoadError } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/use-permissions";
import { getActivity } from "@/lib/crm-api";
import { formatDateTime } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { ActivityRecord } from "./activity-record";
import { actionText } from "./activity-text";

/** The latest five things a staff member did, and the way to all of them. Nothing for a role without the activity log. */
export function RecentActivity({ query }: { query: { staffId: string } }) {
  const { can } = usePermissions();
  const latest = { ...query, pageSize: 5 };
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: qk.crm.activity(latest),
    queryFn: () => getActivity(latest),
    enabled: can("activity.view"),
  });
  if (!can("activity.view")) return null;
  return (
    <Card>
      <CardTitle className="mb-3">Recent activity</CardTitle>
      {isError && !data ? (
        <LoadError title="Couldn't load the activity." onRetry={refetch} retrying={isFetching} />
      ) : !data ? (
        <Skeleton className="h-32" />
      ) : data.items.length === 0 ? (
        <p className="text-text-secondary">Nothing yet.</p>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {data.items.map(({ id, action, record, createdAt }) => (
              <li
                key={id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5 text-sm first:pt-0"
              >
                <span className="min-w-0">
                  {actionText(action)} {/* a login is about the person whose page this is */}
                  {record.id !== query.staffId && <ActivityRecord record={record} />}
                </span>
                <time dateTime={createdAt} className="text-text-secondary tabular-nums">
                  {formatDateTime(createdAt)}
                </time>
              </li>
            ))}
          </ul>
          <Link href={`/crm/activity/?staffId=${query.staffId}`} className={`${buttonClass()} mt-3`}>
            All activity
          </Link>
        </>
      )}
    </Card>
  );
}
