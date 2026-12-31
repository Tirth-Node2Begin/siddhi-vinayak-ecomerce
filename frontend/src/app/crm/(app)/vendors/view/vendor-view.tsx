"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Mail, Truck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { KeyValueList } from "@/components/crm/key-value-list";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { PhoneLink } from "@/components/crm/phone-link";
import { ActiveBadge, StatusBadge } from "@/components/crm/status-badge";
import { VendorFormDialog } from "@/components/crm/vendor-form-dialog";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError, StackedEmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getVendor, type VendorDetail } from "@/lib/crm-api";
import { formatDate, formatDateInSentence, formatMoney } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { STATES } from "@/shared/constants";
import { lastVendorList } from "../last-list";
import { VendorStatusDialog } from "./vendor-status-dialog";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const PURCHASE_COLUMNS: Column<VendorDetail["recentPurchases"][number]>[] = [
  {
    key: "purchaseNumber",
    head: "Purchase",
    card: "1 left",
    // the code font has no 600, the browser would fake it
    cell: (purchase) => <span className="font-mono font-normal">{purchase.purchaseNumber}</span>,
  },
  {
    key: "vendorInvoiceNumber",
    head: "Invoice",
    card: "2 left",
    className: "w-full whitespace-normal wrap-anywhere",
    cell: (purchase) => purchase.vendorInvoiceNumber,
  },
  {
    key: "vendorInvoiceDate",
    head: "Invoice date",
    card: "3 left",
    cell: (purchase) => <span className="tabular-nums">{formatDate(purchase.vendorInvoiceDate)}</span>,
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (purchase) => <StatusBadge status={purchase.status} />,
  },
  {
    key: "totalPaise",
    head: "Total",
    right: true,
    card: "2 right",
    cell: (purchase) => formatMoney(purchase.totalPaise),
  },
];

export function VendorSkeleton() {
  return (
    <>
      <PageHeader
        back={{ href: lastVendorList(), label: "Vendors" }}
        title="Vendor"
        badge={<Skeleton className="h-6 w-20" />}
        note={<Skeleton className="h-6 w-48" />}
      />
      <div aria-busy className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="h-80 lg:order-last">
          <Skeleton className="h-5 w-24" />
        </Card>
        <Card className="h-96 lg:col-span-2">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}

function DetailsCard({ vendor }: { vendor: VendorDetail }) {
  const { gstin, contactPerson, mobile, email, addressLine1, city, stateCode, pincode, notes } = vendor;
  const address = [addressLine1, [city, pincode].filter(Boolean).join(" "), stateCode && STATES[stateCode]].filter(
    Boolean,
  );
  const empty = !(gstin || contactPerson || mobile || email || address.length > 0 || notes);
  return (
    <Card>
      <CardTitle className="mb-4">Details</CardTitle>
      {empty && <p className="text-sm text-text-secondary">Only the name is known so far.</p>}
      <KeyValueList
        rows={[
          ["GSTIN", gstin && <span className="font-mono">{gstin}</span>],
          ["Contact person", contactPerson],
          ["Phone", mobile && <PhoneLink number={mobile} />],
          [
            "Email",
            email && (
              // the same room for the finger as PhoneLink
              <a
                href={`mailto:${email}`}
                className="-mx-2 -my-2 inline-flex min-h-9 items-center gap-1.5 rounded-field px-2 transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:min-h-11"
              >
                <Mail aria-hidden className="size-3.5 shrink-0 text-text-secondary" />
                <span className="min-w-0 wrap-anywhere">{email}</span>
              </a>
            ),
          ],
          ["Address", address.length > 0 && <span className="whitespace-pre-line">{address.join("\n")}</span>],
        ]}
      />
      {notes && (
        <div className="mt-4 border-t border-border pt-4 text-sm">
          <h3 className="mb-1 font-normal text-text-secondary">Notes</h3>
          <p className="wrap-anywhere whitespace-pre-line">{notes}</p>
        </div>
      )}
    </Card>
  );
}

function Vendor({ vendor }: { vendor: VendorDetail }) {
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<"edit" | "status">();
  const { id, isActive, purchaseCount } = vendor;
  const canManage = can("purchases.manage");
  const count = purchaseCount.toLocaleString("en-IN");
  const close = () => setDialog(undefined);
  return (
    <>
      <PageHeader
        back={{ href: lastVendorList(), label: "Vendors" }}
        title={vendor.name}
        badge={<ActiveBadge active={isActive} />}
        note={`Added ${formatDateInSentence(vendor.createdAt)}`}
        actions={
          canManage && (
            <>
              <Button onClick={() => setDialog("status")}>{isActive ? "Deactivate" : "Reactivate"}</Button>
              <Button variant="crm-action" onClick={() => setDialog("edit")}>
                Edit
              </Button>
            </>
          )
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {/* first on phones, where a call needs the number at once */}
        <div className="min-w-0 lg:order-last">
          <DetailsCard vendor={vendor} />
        </div>
        <div className="min-w-0 lg:col-span-2">
          <DataTable
            label="Recent purchases"
            columns={PURCHASE_COLUMNS}
            rows={vendor.recentPurchases}
            href={(purchase) => `/crm/purchases/view/?id=${purchase.id}`}
            heading={
              <>
                <CardTitle>Recent purchases</CardTitle>
                {purchaseCount > 0 && (
                  <Link href={`/crm/purchases/?vendor=${id}`} className={buttonClass({ size: "sm" })}>
                    {purchaseCount === 1 ? "1 purchase" : `All ${count} purchases`}
                    <ArrowRight aria-hidden className="size-4" />
                  </Link>
                )}
              </>
            }
            empty={
              <StackedEmptyState
                icon={Truck}
                title="No purchases yet."
                description="They appear here as soon as someone adds one from this vendor."
              />
            }
          />
        </div>
      </div>
      {canManage && dialog === "edit" && <VendorFormDialog vendor={vendor} onClose={close} />}
      {canManage && dialog === "status" && <VendorStatusDialog vendor={vendor} onClose={close} />}
    </>
  );
}

export function VendorView() {
  const id = useSearchParams().get("id") ?? "";
  const { data: me } = useMe();
  const { can } = usePermissions();
  const valid = UUID.test(id);
  const {
    data: vendor,
    error,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: qk.crm.vendor(id),
    queryFn: () => getVendor(id),
    enabled: !!me && valid && can("purchases.view"),
  });
  const refused = !can("purchases.view") || (error instanceof ApiError && error.code === "FORBIDDEN");

  const name = (!refused && vendor?.name) || "Vendor";
  useEffect(() => {
    document.title = `${name} | Siddhi Vinayak CRM`;
  }, [name]);

  if (!me) return <VendorSkeleton />;
  if (refused) return <NotAllowed title="Vendor" />;
  if (vendor) return <Vendor key={vendor.id} vendor={vendor} />;
  if (valid && vendor === undefined && !isError) return <VendorSkeleton />;
  return (
    <>
      <PageHeader back={{ href: lastVendorList(), label: "Vendors" }} title="Vendor" />
      <Card>
        {valid && isError ? (
          <LoadError
            title="Couldn't load this vendor."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={refetch}
            retrying={isFetching}
          />
        ) : (
          <EmptyState
            title={valid ? "This vendor doesn't exist." : "This link doesn't lead to a vendor."}
            description={valid ? "The address may be wrong." : "Part of it may be missing."}
            action={
              <Link href="/crm/vendors/" className={buttonClass()}>
                All vendors
              </Link>
            }
          />
        )}
      </Card>
    </>
  );
}
