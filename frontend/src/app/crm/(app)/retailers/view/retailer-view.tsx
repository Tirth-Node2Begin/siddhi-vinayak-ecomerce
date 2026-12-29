"use client";

import { useQuery } from "@tanstack/react-query";
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageActions, PageHeader } from "@/components/crm/page-header";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/ui/empty-state";
import { Tooltip } from "@/components/ui/tooltip";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getRetailer, type RetailerAction, type RetailerDetail } from "@/lib/crm-api";
import { formatDateInSentence } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { RETAILER_DOCUMENTS, RETAILER_STATUSES, type RetailerStatus } from "@/shared/constants";
import { lastRetailerList } from "../last-list";
import { DecisionDialog, DECISIONS } from "./decision-dialog";
import { DocumentViewer } from "./document-viewer";
import { RetailerCards } from "./retailer-cards";
import { RetailerSkeleton } from "./retailer-skeleton";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The main button last */
const NEXT: Record<RetailerStatus, { actions: RetailerAction[]; note: string }> = {
  PENDING: { actions: ["reject", "approve"], note: "Compare the details with the documents, then decide." },
  APPROVED: { actions: ["suspend"], note: "This retailer can buy at retailer prices." },
  SUSPENDED: { actions: ["reactivate"], note: "This retailer can't buy until someone reactivates them." },
  REJECTED: { actions: [], note: "Only the retailer can correct this application and send it again." },
};

type Step = { action: RetailerAction; from: RetailerStatus; updatedAt: string; open: boolean };

function Review({ retailer }: { retailer: RetailerDetail }) {
  const { needs } = usePermissions();
  const [step, setStep] = useState<Step>();
  const [conflict, setConflict] = useState<ApiError>();
  const { status, missingDocuments } = retailer;
  const { actions, note } = NEXT[status];
  const notAllowed = needs("retailers.approve");
  const missing =
    status === "PENDING" && missingDocuments.length > 0
      ? `Approve is off until the retailer sends: ${missingDocuments.map((kind) => RETAILER_DOCUMENTS[kind]).join(", ")}.`
      : "";

  function close() {
    setStep((current) => current && { ...current, open: false });
    // after a decision the button that opened the dialog is gone, and with it the focus
    setTimeout(() => {
      if (document.activeElement === document.body) document.querySelector("h1")?.focus();
    }, 300);
  }

  return (
    <>
      <PageHeader
        back={{ href: lastRetailerList(), label: "Retailers" }}
        title={retailer.businessName}
        badge={<StatusBadge status={status} />}
        note={`Submitted ${formatDateInSentence(retailer.submittedAt)}`}
      />
      {conflict && (
        <p role="alert" className="mb-4 flex gap-2.5 rounded-card bg-warning-bg p-4 text-warning">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>
            The status is now {RETAILER_STATUSES[conflict.currentStatus as RetailerStatus]?.label ?? "a different one"}.
            {conflict.updatedAt &&
              ` ${conflict.updatedBy ? `${conflict.updatedBy} changed it` : "It changed"} on ${formatDateInSentence(conflict.updatedAt)}.`}{" "}
            Check the application again before you decide.
          </span>
        </p>
      )}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <RetailerCards retailer={retailer} />
        </div>
        {/* From 1024 px as high as the window, with the buttons above the document, so both stay in view and neither
            covers the other. Below that the buttons go to the bottom of the screen. */}
        <div className="min-w-0 max-lg:contents lg:sticky lg:top-4 lg:flex lg:h-[calc(100dvh-2rem)] lg:min-h-140 lg:flex-col lg:gap-4">
          <Card className="flex flex-wrap items-center justify-between gap-3 max-lg:order-last md:max-lg:sticky md:max-lg:bottom-4 md:max-lg:z-10 md:max-lg:shadow-float">
            <p className="min-w-0 flex-1 basis-52 text-sm">{missing || note}</p>
            {actions.length > 0 && (
              <PageActions>
                {actions.map((action) => {
                  const off = notAllowed || (action === "approve" ? missing : "");
                  return (
                    <Tooltip key={action} label={off}>
                      <Button
                        variant={DECISIONS[action].danger ? "danger" : "crm-action"}
                        aria-disabled={off !== ""}
                        onClick={() => {
                          setConflict(undefined);
                          setStep({ action, from: status, updatedAt: retailer.updatedAt, open: true });
                        }}
                      >
                        {DECISIONS[action].action}
                      </Button>
                    </Tooltip>
                  );
                })}
              </PageActions>
            )}
          </Card>
          <DocumentViewer retailer={retailer} />
        </div>
      </div>
      {step && (
        <DecisionDialog
          // the same decision after a new submission starts empty
          key={`${step.action}-${step.updatedAt}`}
          retailer={retailer}
          action={step.action}
          from={step.from}
          updatedAt={step.updatedAt}
          open={step.open}
          onClose={close}
          onConflict={setConflict}
        />
      )}
    </>
  );
}

export function RetailerView() {
  const id = useSearchParams().get("id");
  const { data: me } = useMe();
  const { can } = usePermissions();
  const valid = id !== null && UUID.test(id);
  const {
    data: retailer,
    error,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: qk.crm.retailer(id ?? ""),
    queryFn: () => getRetailer(id!),
    enabled: !!me && valid && can("customers.view"),
  });
  const refused = !can("customers.view") || (error instanceof ApiError && error.code === "FORBIDDEN");

  // several reviews are often open side by side
  const name = refused ? "Retailer" : retailer?.businessName;
  useEffect(() => {
    if (name) document.title = `${name} | Siddhi Vinayak CRM`;
  }, [name]);

  if (!me) return <RetailerSkeleton />;
  if (refused) return <NotAllowed title="Retailer" />;
  if (retailer) return <Review key={retailer.id} retailer={retailer} />;
  if (valid && retailer === undefined && !isError) return <RetailerSkeleton />;
  return (
    <>
      <PageHeader back={{ href: lastRetailerList(), label: "Retailers" }} title="Retailer" />
      <Card>
        {valid && isError ? (
          <LoadError
            title="Couldn't load this retailer."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={refetch}
            retrying={isFetching}
          />
        ) : (
          <EmptyState
            title={valid ? "This retailer doesn't exist." : "This address isn't complete."}
            description={valid ? "The application may have been removed." : "Open the retailer from the list."}
            action={
              <Link href="/crm/retailers/" className={buttonClass()}>
                All retailers
              </Link>
            }
          />
        )}
      </Card>
    </>
  );
}
