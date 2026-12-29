import { CircleAlert, CircleCheck, TriangleAlert, User } from "lucide-react";
import Link from "next/link";
import { KeyValueList } from "@/components/crm/key-value-list";
import { PhoneLink } from "@/components/crm/phone-link";
import { StatusBadge } from "@/components/crm/status-badge";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import type { RetailerDetail } from "@/lib/crm-api";
import { formatDateInSentence } from "@/lib/format";
import { BUSINESS_TYPES, RETAILER_STATUSES, STATES, type StateCode } from "@/shared/constants";

function Checks({ retailer }: { retailer: RetailerDetail }) {
  const { checks, address } = retailer;
  const gstinState = STATES[checks.gstinStateCode as StateCode] ?? `the unknown state ${checks.gstinStateCode}`;
  const rows = [
    { ok: checks.gstinFormat, yes: "The GSTIN has the right format.", no: "The GSTIN has the wrong format." },
    {
      ok: checks.gstinCheckDigit,
      yes: "The check digit of the GSTIN is right.",
      no: "The check digit of the GSTIN is wrong. It may be mistyped.",
    },
    { ok: checks.panMatches, yes: "The PAN matches the GSTIN.", no: "The PAN doesn't match the GSTIN." },
    {
      ok: checks.stateMatches,
      yes: "The GSTIN and the address are in the same state.",
      no: `The GSTIN is from ${gstinState}, but the address is in ${STATES[address.stateCode]}. You can still approve.`,
      warning: true,
    },
  ];
  return (
    <ul aria-label="Automatic checks" className="mt-4 flex flex-col gap-2.5 border-t border-border pt-4 text-sm">
      {rows.map(({ ok, yes, no, warning }) => {
        const Icon = ok ? CircleCheck : warning ? TriangleAlert : CircleAlert;
        return (
          <li key={yes} className="flex gap-2">
            <Icon
              aria-hidden
              className={cn("mt-0.5 size-4 shrink-0", ok ? "text-success" : warning ? "text-warning" : "text-danger")}
            />
            {ok ? yes : no}
          </li>
        );
      })}
    </ul>
  );
}

function History({ history }: { history: RetailerDetail["history"] }) {
  return (
    <ol className="text-sm">
      {history.map((event, index) => {
        const latest = index === history.length - 1;
        const to = RETAILER_STATUSES[event.toStatus].label;
        return (
          <li key={event.id} className="relative flex gap-3 pb-5 last:pb-0">
            {/* the line down to the event after it */}
            {!latest && <span aria-hidden className="absolute top-5 bottom-0 left-1.25 w-px bg-border" />}
            <span
              aria-hidden
              className={cn(
                "mt-1.25 size-2.75 shrink-0 rounded-full",
                latest ? "bg-text" : "border border-border-input bg-bg",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap justify-between gap-x-4">
                <span className={cn(latest && "font-semibold")}>
                  {event.fromStatus ? `${RETAILER_STATUSES[event.fromStatus].label} → ${to}` : `Applied → ${to}`}
                </span>
                <time dateTime={event.createdAt} className="text-text-secondary">
                  {formatDateInSentence(event.createdAt)}
                </time>
              </p>
              <p className="text-text-secondary">{event.actorName ?? "The retailer"}</p>
              {event.reason && <p className="mt-1 wrap-anywhere whitespace-pre-line">{event.reason}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** The business and the contact/history stack share one grid row on wider screens. */
export function RetailerCards({ retailer }: { retailer: RetailerDetail }) {
  const { address, submissionCount } = retailer;
  return (
    <>
      <Card className="min-w-0">
        <CardTitle className="mb-4">Business info</CardTitle>
        <KeyValueList
          rows={[
            ["Name", retailer.businessName],
            ["Type", BUSINESS_TYPES[retailer.businessType]],
            [
              "Address",
              <>
                {[address.line1, address.line2].filter(Boolean).join(", ")}
                <br />
                {address.city} {address.pincode}
                <br />
                {STATES[address.stateCode]}
              </>,
            ],
            [
              "GSTIN",
              <span key="gstin" className="font-mono">
                {retailer.gstin}
              </span>,
            ],
            [
              "PAN",
              <span key="pan" className="font-mono">
                {retailer.pan}
              </span>,
            ],
          ]}
        />
        <Checks retailer={retailer} />
      </Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Contact</CardTitle>
            <Link href={`/crm/customers/view/?id=${retailer.userId}`} className={buttonClass({ size: "sm" })}>
              <User aria-hidden className="size-4" />
              Customer profile
            </Link>
          </div>
          <KeyValueList
            rows={[
              ["Name", retailer.contactName],
              ["Phone", retailer.mobile && <PhoneLink number={retailer.mobile} />],
              ["Email", retailer.email],
              ["Login", retailer.accountStatus === "DISABLED" && <StatusBadge status="DISABLED" />],
            ]}
          />
        </Card>
        <Card className="flex-1">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <CardTitle>History</CardTitle>
            <span className="text-sm text-text-secondary">
              Submitted {submissionCount === 1 ? "once" : `${submissionCount} times`}
            </span>
          </div>
          <History history={retailer.history} />
        </Card>
      </div>
    </>
  );
}
