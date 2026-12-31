import type { OrderDetail } from "@/lib/crm-api";
import { cn } from "@/lib/cn";
import { formatDateInSentence } from "@/lib/format";
import { ORDER_STATUSES } from "@/shared/constants";

const OTHER_EVENTS: Record<string, string | undefined> = {
  NOTE: "Note",
  PAYMENT: "Payment received",
  REFUND: "Refunded",
  RETURN: "Returned",
};

/** What happened to an order and who did it, the latest first. */
export function OrderTimeline({ events }: { events: OrderDetail["events"] }) {
  return (
    <ol className="text-sm">
      {events.toReversed().map((event, index) => {
        const title = event.toStatus ? ORDER_STATUSES[event.toStatus].label : (OTHER_EVENTS[event.kind] ?? event.kind);
        const latest = index === 0;
        return (
          <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
            {/* the line down to the event before it */}
            {index < events.length - 1 && (
              <span aria-hidden className="absolute top-5 bottom-0 left-1.25 w-px bg-border" />
            )}
            <span
              aria-hidden
              className={cn(
                "mt-1.25 size-2.75 shrink-0 rounded-full",
                latest ? "bg-text" : "border border-border-input bg-bg",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap justify-between gap-x-4">
                <span className={cn(latest && "font-semibold")}>{title}</span>
                <time dateTime={event.createdAt} className="text-text-secondary">
                  {formatDateInSentence(event.createdAt)}
                </time>
              </p>
              <p className="text-text-secondary">{event.actorName ?? "Automatic"}</p>
              {event.note && event.note !== title && <p className="mt-1 wrap-anywhere">{event.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
