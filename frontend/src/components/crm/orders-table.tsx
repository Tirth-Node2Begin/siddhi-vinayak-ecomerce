import type { ComponentProps } from "react";
import type { OrderListItem } from "@/lib/crm-api";
import { formatDateTime, formatMoney } from "@/lib/format";
import { BUYER_TYPES } from "@/shared/constants";
import { DataTable, type Column } from "./data-table";
import { StatusBadge } from "./status-badge";

const COLUMNS: Column<OrderListItem>[] = [
  {
    key: "orderNumber",
    head: "Order",
    card: "1 left",
    cell: (order) => (
      <>
        {/* the code font has no 600, the browser would fake it */}
        <span className="font-mono font-normal">{order.orderNumber}</span>
        {/* in a narrow table it stands here, so the name of the buyer has room */}
        <span className="hidden text-xs font-normal text-text-secondary tabular-nums md:@max-[52rem]:block">
          {formatDateTime(order.createdAt)}
        </span>
      </>
    ),
  },
  {
    key: "createdAt",
    head: "Date",
    sortable: true,
    card: "3 left",
    className: "md:@max-[52rem]:hidden",
    cell: (order) => <span className="tabular-nums">{formatDateTime(order.createdAt)}</span>,
  },
  {
    key: "buyerName",
    head: "Buyer",
    card: "2 left",
    className: "w-full whitespace-normal",
    cell: (order) => (
      <>
        {order.buyerName}
        <span className="block text-xs text-text-secondary">
          {BUYER_TYPES[order.buyerType]} · {order.city}
        </span>
      </>
    ),
  },
  {
    key: "itemCount",
    head: "Items",
    right: true,
    className: "md:@max-[52rem]:hidden",
    cell: (order) => order.itemCount,
  },
  {
    key: "paymentStatus",
    head: "Payment",
    card: "3 right",
    className: "md:text-center md:@max-[52rem]:hidden",
    cell: (order) => <StatusBadge status={order.paymentStatus} />,
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (order) => <StatusBadge status={order.status} />,
  },
  {
    key: "totalPaise",
    head: "Total",
    sortable: true,
    right: true,
    card: "2 right",
    cell: (order) => formatMoney(order.totalPaise),
  },
];

/** The orders on the list and on the dashboard. A row opens the order. */
export function OrdersTable(
  props: Omit<ComponentProps<typeof DataTable<OrderListItem>>, "label" | "columns" | "href">,
) {
  return <DataTable {...props} label="Orders" columns={COLUMNS} href={(order) => `/crm/orders/view/?id=${order.id}`} />;
}
