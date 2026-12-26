"use client";

import { ClipboardCheck, IndianRupee, PackageCheck, Store, Truck } from "lucide-react";
import Link from "next/link";
import { LoadError } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/hooks/use-dashboard";
import { cn } from "@/lib/cn";
import type { AttentionKind } from "@/lib/crm-api";
import { formatAgo } from "@/lib/format";

const TASKS: Record<AttentionKind, { verb: string; icon: typeof Store }> = {
  CONFIRM_ORDER: { verb: "Confirm", icon: ClipboardCheck },
  PACK_ORDER: { verb: "Pack", icon: PackageCheck },
  DISPATCH_ORDER: { verb: "Dispatch", icon: Truck },
  REFUND_ORDER: { verb: "Refund", icon: IndianRupee },
  REVIEW_RETAILER: { verb: "Review", icon: Store },
};

const ROW = "flex min-h-14 items-center gap-3";

/** The five oldest things that wait for us: in the bell and on the dashboard. */
export function AttentionList({ onChoose }: { onChoose?: () => void }) {
  const { data, isError, isFetching, refetch } = useDashboard();

  if (!data && isError) {
    return <LoadError title="Couldn't load what is waiting." onRetry={refetch} retrying={isFetching} />;
  }
  if (data?.attention.length === 0) {
    return <p className="py-6 text-center text-text-secondary">Nothing is waiting.</p>;
  }
  const more = data ? data.attentionTotal - data.attention.length : 0;
  return (
    <>
      <ul className="flex flex-1 flex-col divide-y divide-border">
        {(data?.attention ?? Array.from({ length: 5 }, () => undefined)).map((item, index) => {
          if (!item) {
            return (
              <li key={index} className={cn(ROW, "max-h-20 flex-1")}>
                <Skeleton className="size-9" />
                <Skeleton className="h-4 w-36" />
              </li>
            );
          }
          const { verb, icon: Icon } = TASKS[item.kind];
          const retailer = item.kind === "REVIEW_RETAILER";
          return (
            <li key={item.id} className="flex max-h-20 flex-1">
              <Link
                href={retailer ? "/crm/retailers/" : `/crm/orders/view/?id=${item.id}`}
                onClick={onChoose}
                className={cn(
                  ROW,
                  "-mx-2 min-w-0 flex-1 rounded-field px-2 text-[15px]/5 transition hover:bg-bg-subtle",
                )}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-field bg-bg-muted">
                  <Icon aria-hidden className="size-5" />
                </span>
                {/* the time goes under the name when there is no room beside it */}
                <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
                  <span>
                    {verb} <span className={cn(!retailer && "font-mono text-sm")}>{item.title}</span>
                  </span>
                  <span className="text-sm text-text-secondary">{formatAgo(item.since)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {more > 0 && <p className="pt-2 text-sm text-text-secondary">And {more} more.</p>}
    </>
  );
}
