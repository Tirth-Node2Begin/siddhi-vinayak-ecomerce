"use client";

import { useQuery } from "@tanstack/react-query";
import { User } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { KeyValueList } from "@/components/crm/key-value-list";
import { NotAllowed } from "@/components/crm/not-allowed";
import { OrderTimeline } from "@/components/crm/order-timeline";
import { PageHeader } from "@/components/crm/page-header";
import { PhoneLink } from "@/components/crm/phone-link";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/ui/empty-state";
import { Tooltip } from "@/components/ui/tooltip";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getOrder, type OrderDetail } from "@/lib/crm-api";
import { formatDateInSentence, formatMoney, formatQuantity } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { BUYER_TYPES, DELIVERY_METHODS, PAYMENT_METHODS, STATES, type OrderStatus } from "@/shared/constants";
import { CancelDialog } from "./cancel-dialog";
import { lastList } from "../last-list";
import { OrderSkeleton } from "./order-skeleton";
import { StepDialog, STEPS, type StepTo } from "./step-dialog";

/** The main button first */
const NEXT: Partial<Record<OrderStatus, StepTo[]>> = {
  PLACED: ["CONFIRMED"],
  CONFIRMED: ["PACKED"],
  PACKED: ["DISPATCHED"],
  DISPATCHED: ["DELIVERED", "OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
};

/** Until it has left the shop */
const CANCELLABLE: OrderStatus[] = ["AWAITING_PAYMENT", "PLACED", "CONFIRMED", "PACKED"];

type Item = OrderDetail["items"][number];

const ITEM_COLUMNS: Column<Item>[] = [
  {
    key: "product",
    head: "Item",
    card: "1 left",
    className: "w-full whitespace-normal",
    cell: (item) => (
      <>
        {item.productName}
        <span className="block text-xs text-text-secondary">
          {item.variantLabel} · <span className="font-mono">{item.sku}</span>
        </span>
        {item.note && <span className="block text-sm wrap-anywhere">“{item.note}”</span>}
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
          × {formatMoney(item.unitPricePaise)} + {item.gstRateBp / 100}% GST
        </span>
        {item.returnedQuantity > 0 && <span className="block text-xs">{item.returnedQuantity} returned</span>}
      </>
    ),
  },
  { key: "price", head: "Price", right: true, cell: (item) => formatMoney(item.unitPricePaise) },
  { key: "gst", head: "GST", right: true, cell: (item) => `${item.gstRateBp / 100}%` },
  { key: "total", head: "Total", right: true, card: "1 right", cell: (item) => formatMoney(item.totalPaise) },
];

const money = (paise: number) => paise !== 0 && formatMoney(paise);

function Totals({ order }: { order: OrderDetail }) {
  return (
    <div className="p-4 max-md:mt-2 max-md:on-card max-md:rounded-card max-md:bg-bg md:border-t md:border-border md:p-5">
      <div className="tabular-nums md:ml-auto md:w-80">
        <KeyValueList
          rows={[
            ["Goods, without GST", formatMoney(order.subtotalPaise)],
            ["Delivery", money(order.deliveryChargePaise) || "Free"],
            ["CGST", money(order.cgstPaise)],
            ["SGST", money(order.sgstPaise)],
            ["IGST", money(order.igstPaise)],
            ["Rounding", money(order.roundOffPaise)],
          ]}
        />
        <p className="mt-3 flex justify-between gap-4 border-t border-border pt-3 font-semibold">
          <span>Total</span>
          {formatMoney(order.totalPaise)}
        </p>
      </div>
    </div>
  );
}

function BuyerCards({ order }: { order: OrderDetail }) {
  const { can } = usePermissions();
  const { address } = order;
  return (
    <>
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <CardTitle>Buyer details</CardTitle>
          {order.userId && can("customers.view") && (
            <Link href={`/crm/customers/view/?id=${order.userId}`} className={buttonClass({ size: "sm" })}>
              <User aria-hidden className="size-4" />
              Customer profile
            </Link>
          )}
        </div>
        <KeyValueList
          rows={[
            ["Name", order.buyerName],
            ["Contact", order.contactName !== order.buyerName && order.contactName],
            ["Buys as", BUYER_TYPES[order.buyerType]],
            ["Phone", <PhoneLink key="phone" number={order.mobile} />],
            ["Bill to", order.invoiceBusinessName !== order.buyerName && order.invoiceBusinessName],
            ["GSTIN", order.invoiceGstin && <span className="font-mono">{order.invoiceGstin}</span>],
          ]}
        />
        {order.customerNote && (
          <p className="mt-4 rounded-field bg-bg-muted p-3 text-sm wrap-anywhere">
            <span className="block font-semibold">Note from the buyer</span>
            {order.customerNote}
          </p>
        )}
      </Card>
      <Card>
        <CardTitle className="mb-4">Home</CardTitle>
        <address className="text-sm leading-6 wrap-anywhere not-italic">
          {[address.line1, address.line2, address.landmark].filter(Boolean).join(", ")}
          <br />
          {address.city} {address.pincode}
          <br />
          {STATES[address.stateCode]}
        </address>
      </Card>
    </>
  );
}

function SideCards({ order }: { order: OrderDetail }) {
  const { delivery, invoice } = order;
  return (
    <>
      <Card>
        <CardTitle className="mb-4">Delivery</CardTitle>
        {!delivery && !order.receiverName && (
          <p className="text-sm text-text-muted">
            {order.status === "CANCELLED" ? "Order cancelled." : "Delivery details will appear at dispatch."}
          </p>
        )}
        <KeyValueList
          rows={[
            ["Sent by", delivery && DELIVERY_METHODS[delivery.method]],
            [delivery?.method === "TRANSPORT" ? "Transporter" : "Courier", delivery?.carrierName],
            [
              delivery?.method === "TRANSPORT" ? "LR or docket number" : "Tracking number",
              delivery?.trackingNumber && <span className="font-mono">{delivery.trackingNumber}</span>,
            ],
            ["Vehicle", delivery?.vehicleNumber && <span className="font-mono">{delivery.vehicleNumber}</span>],
            ["E-way bill", delivery?.ewayBillNumber && <span className="font-mono">{delivery.ewayBillNumber}</span>],
            ["Expected", delivery?.expectedDeliveryDate && formatDateInSentence(delivery.expectedDeliveryDate)],
            ["Received by", order.receiverName],
          ]}
        />
      </Card>
      <Card>
        <div className="mb-4 flex items-center justify-between gap-3">
          <CardTitle>Payment</CardTitle>
          <StatusBadge status={order.paymentStatus} />
        </div>
        <KeyValueList
          rows={[
            ["Method", PAYMENT_METHODS[order.paymentMethod]],
            ...order.payments.flatMap((payment): [string, ReactNode][] => [
              ["Received", `${formatMoney(payment.amountPaise)}, ${formatDateInSentence(payment.receivedAt)}`],
              ["Reference", payment.reference && <span className="font-mono">{payment.reference}</span>],
            ]),
            ...order.refunds.map((refund): [string, ReactNode] => [
              "Refunded",
              `${formatMoney(refund.amountPaise)}, ${formatDateInSentence(refund.createdAt)}`,
            ]),
            ["Invoice", invoice && <span className="font-mono">{invoice.invoiceNumber}</span>],
            ["Invoice date", invoice && formatDateInSentence(invoice.invoiceDate)],
          ]}
        />
        {!invoice && order.status !== "CANCELLED" && (
          <p className="mt-4 text-sm text-text-muted">The invoice number comes when the order is dispatched.</p>
        )}
      </Card>
    </>
  );
}

export function OrderView() {
  const id = useSearchParams().get("id") ?? "";
  const { data: me } = useMe();
  const { can, needs } = usePermissions();
  const {
    data: order,
    error,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: qk.crm.order(id),
    queryFn: () => getOrder(id),
    enabled: !!me && can("orders.view"),
  });
  const [step, setStep] = useState<{ from: OrderStatus; to: StepTo; open: boolean }>();
  const [cancel, setCancel] = useState<{ from: OrderStatus; open: boolean }>();
  const back = { href: lastList(), label: "Orders" };

  // several orders are often open side by side
  const number = order?.orderNumber;
  useEffect(() => {
    if (number) document.title = `${number} | Siddhi Vinayak CRM`;
  }, [number]);

  if (!can("orders.view") || (error instanceof ApiError && error.code === "FORBIDDEN"))
    return <NotAllowed title="Order" />;
  if (order === undefined && !isError) return <OrderSkeleton />;
  if (!order) {
    return (
      <>
        <PageHeader back={back} title="Order" />
        <Card>
          {isError ? (
            <LoadError title="Couldn't load this order." onRetry={refetch} retrying={isFetching} />
          ) : (
            <EmptyState
              title="This order doesn't exist."
              description="The address may be wrong."
              action={
                <Link href="/crm/orders/" className={buttonClass()}>
                  All orders
                </Link>
              }
            />
          )}
        </Card>
      </>
    );
  }

  const off = needs("orders.update_status");
  const button = (to: StepTo, main: boolean) => (
    <Tooltip label={off}>
      <Button
        variant={main ? "crm-action" : "secondary"}
        aria-disabled={off !== ""}
        onClick={() => setStep({ from: order.status, to, open: true })}
      >
        {STEPS[to].action}
      </Button>
    </Tooltip>
  );
  function close() {
    setStep((current) => current && { ...current, open: false });
    setCancel((current) => current && { ...current, open: false });
    // after the last step the button that opened the dialog is gone, and with it the focus
    setTimeout(() => {
      if (document.activeElement === document.body) document.querySelector("h1")?.focus();
    }, 300);
  }

  const [main, other] = NEXT[order.status] ?? [];
  const canCancel = CANCELLABLE.includes(order.status) && can("orders.cancel");
  return (
    <>
      <PageHeader
        back={back}
        title={
          <>
            Order <span className="whitespace-nowrap">{order.orderNumber}</span>
          </>
        }
        badge={<StatusBadge status={order.status} />}
        note={
          order.status === "AWAITING_PAYMENT"
            ? "Waiting for the online payment. It moves on by itself when the money arrives."
            : (order.cancelReason ?? `Ordered ${formatDateInSentence(order.createdAt)}`)
        }
        actions={
          (main || canCancel) && (
            <>
              {canCancel && (
                <Button variant="ghost" onClick={() => setCancel({ from: order.status, open: true })}>
                  Cancel order
                </Button>
              )}
              {other && button(other, false)}
              {main && button(main, true)}
            </>
          )
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <BuyerCards order={order} />
          <DataTable
            label="Items"
            columns={ITEM_COLUMNS}
            rows={order.items}
            empty={null}
            heading={<CardTitle>Items</CardTitle>}
            footer={<Totals order={order} />}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <SideCards order={order} />
          <Card>
            <CardTitle className="mb-4">What happened</CardTitle>
            <OrderTimeline events={order.events} />
          </Card>
        </div>
      </div>
      {step && <StepDialog key={step.to} {...step} order={order} onClose={close} />}
      {cancel && <CancelDialog {...cancel} order={order} onClose={close} />}
    </>
  );
}
