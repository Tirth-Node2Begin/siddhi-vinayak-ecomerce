import Link from "next/link";
import type { ReactNode } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { KeyValueList } from "@/components/crm/key-value-list";
import { ActiveBadge } from "@/components/crm/status-badge";
import { CardTitle } from "@/components/ui/card";
import { usePermissions } from "@/hooks/use-permissions";
import type { PurchaseDetail, PurchaseItem } from "@/lib/crm-api";
import { formatDateInSentence, formatMoney, formatQuantity } from "@/lib/format";
import { Columns, Mono, Section } from "../../products/editor/parts";
import { InvoiceLinks } from "./invoice-file";

const COLUMNS: Column<PurchaseItem & { id: string }>[] = [
  {
    key: "item",
    head: "Item",
    card: "1 left",
    className: "w-full whitespace-normal wrap-anywhere",
    cell: (item) => (
      <>
        {item.productName}
        <span className="block text-xs font-normal text-text-secondary">
          {item.variantLabel} · <span className="font-mono">{item.sku}</span>
        </span>
      </>
    ),
  },
  {
    key: "quantity",
    head: "Quantity",
    right: true,
    card: "2 left",
    className: "max-md:col-span-2 max-md:text-left max-md:text-text-secondary",
    cell: (item) => (
      <>
        {formatQuantity(item.quantity, item.unit)}
        <span className="md:hidden">
          {" "}
          × {formatMoney(item.costPricePaise)} + {item.gstRateBp / 100}% GST
        </span>
      </>
    ),
  },
  { key: "cost", head: "Cost", right: true, cell: (item) => formatMoney(item.costPricePaise) },
  {
    key: "gst",
    head: "GST",
    right: true,
    cell: (item) => (
      <>
        {formatMoney(item.taxPaise)}
        <span className="block text-xs text-text-secondary">{item.gstRateBp / 100}%</span>
      </>
    ),
  },
  { key: "total", head: "Total", right: true, card: "1 right", cell: (item) => formatMoney(item.totalPaise) },
];

type Sums = Pick<PurchaseDetail, "subtotalPaise" | "taxPaise" | "totalPaise">;

export const Totals = ({ subtotalPaise, taxPaise, totalPaise }: Sums) => (
  <div className="tabular-nums">
    <KeyValueList
      rows={[
        ["Goods, without GST", formatMoney(subtotalPaise)],
        ["GST", formatMoney(taxPaise)],
      ]}
    />
    <p className="mt-3 flex justify-between gap-4 border-t border-border pt-3 font-semibold">
      <span>Total</span>
      {formatMoney(totalPaise)}
    </p>
  </div>
);

const at = (time: string | null, by: string | null) => time && formatDateInSentence(time) + (by ? ` by ${by}` : "");

export const historyRows = (purchase: PurchaseDetail): [string, ReactNode][] => [
  ["Added", at(purchase.createdAt, purchase.createdBy)],
  ["Received", at(purchase.receivedAt, purchase.receivedBy)],
  ["Cancelled", at(purchase.cancelledAt, purchase.cancelledBy)],
];

/** A purchase as plain text: one that is received or cancelled, or for whoever can't change it */
export function PurchaseRecord({ purchase }: { purchase: PurchaseDetail }) {
  const { can } = usePermissions();
  const { vendor, invoice } = purchase;
  return (
    <Columns
      main={
        <>
          <DataTable
            label="Items"
            columns={COLUMNS}
            rows={purchase.items.map((item) => ({ ...item, id: item.variantId }))}
            href={can("catalog.view") ? (item) => `/crm/inventory/view/?id=${item.id}` : undefined}
            empty={null}
            heading={<CardTitle>Items</CardTitle>}
          />
          {purchase.notes && (
            <Section title="Notes">
              <p className="wrap-anywhere whitespace-pre-line">{purchase.notes}</p>
            </Section>
          )}
        </>
      }
      side={
        <>
          <Section title="Totals">
            <Totals {...purchase} />
          </Section>
          <Section title="Vendor's invoice">
            <KeyValueList
              rows={[
                [
                  "Vendor",
                  <span key="vendor" className="flex flex-wrap items-center justify-end gap-2">
                    <Link
                      href={`/crm/vendors/view/?id=${vendor.id}`}
                      className="rounded-field font-semibold hover:bg-bg-muted"
                    >
                      {vendor.name}
                    </Link>
                    {!vendor.isActive && <ActiveBadge active={false} />}
                  </span>,
                ],
                ["GSTIN", vendor.gstin && <Mono>{vendor.gstin}</Mono>],
                ["Invoice number", <Mono key="number">{purchase.vendorInvoiceNumber}</Mono>],
                ["Invoice date", formatDateInSentence(purchase.vendorInvoiceDate)],
              ]}
            />
            {invoice ? <InvoiceLinks {...invoice} /> : <p className="text-sm text-text-secondary">No file attached.</p>}
          </Section>
          <Section title="History">
            <KeyValueList rows={historyRows(purchase)} />
          </Section>
        </>
      }
    />
  );
}
