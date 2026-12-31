"use client";

import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CircleAlert, ClipboardList, Mail } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { parseAsInteger, useQueryState } from "nuqs";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { KeyValueList } from "@/components/crm/key-value-list";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { PhoneLink } from "@/components/crm/phone-link";
import { StatusBadge } from "@/components/crm/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getCustomer, type CustomerAddress, type CustomerDetail, type CustomerOrder } from "@/lib/crm-api";
import { formatDateInSentence, formatDateTime, formatMoney } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { STATES } from "@/shared/constants";
import { BuyerTypeBadge, DisabledBadge } from "../customer-badges";
import { lastCustomerList } from "../last-list";
import { CustomerSkeleton } from "./customer-skeleton";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const ORDER_COLUMNS: Column<CustomerOrder>[] = [
  {
    key: "orderNumber",
    head: "Order",
    card: "1 left",
    className: "w-full",
    cell: (order) => (
      <>
        {/* the code font has no 600, the browser would fake it */}
        <span className="font-mono font-normal">{order.orderNumber}</span>
        <span className="hidden text-xs font-normal text-text-secondary tabular-nums md:@max-[52rem]:block">
          {formatDateTime(order.createdAt)}
        </span>
      </>
    ),
  },
  {
    key: "createdAt",
    head: "Date",
    card: "2 left",
    className: "md:@max-[52rem]:hidden",
    cell: (order) => <span className="tabular-nums">{formatDateTime(order.createdAt)}</span>,
  },
  {
    key: "status",
    head: "Status",
    card: "1 right",
    className: "md:text-center",
    cell: (order) => (
      <>
        <StatusBadge status={order.status} />
        {/* beside the open menu at 1024 px the table is too narrow for a column of its own */}
        <span className="mt-1 hidden md:@max-[36rem]:block">
          <StatusBadge status={order.paymentStatus} />
        </span>
      </>
    ),
  },
  {
    key: "paymentStatus",
    head: "Payment",
    card: "3 left",
    className: "md:text-center md:@max-[36rem]:hidden",
    cell: (order) => <StatusBadge status={order.paymentStatus} />,
  },
  {
    key: "totalPaise",
    head: "Total",
    right: true,
    card: "2 right",
    cell: (order) => formatMoney(order.totalPaise),
  },
];

function Verified({ at }: { at: string | null }) {
  const Icon = at ? BadgeCheck : CircleAlert;
  return (
    <span className="flex items-center justify-end gap-1 text-xs text-text-secondary">
      <Icon aria-hidden className={`size-3.5 shrink-0 ${at ? "text-success" : "text-warning"}`} />
      {at ? "Verified" : "Not verified"}
    </span>
  );
}

function ContactCard({ customer }: { customer: CustomerDetail }) {
  return (
    <Card>
      <CardTitle className="mb-4">Contact</CardTitle>
      <KeyValueList
        rows={[
          [
            "Mobile",
            customer.mobile && (
              <>
                <PhoneLink number={customer.mobile} />
                <Verified at={customer.mobileVerifiedAt} />
              </>
            ),
          ],
          [
            "Email",
            <>
              {/* the same room for the finger as PhoneLink */}
              <a
                href={`mailto:${customer.email}`}
                className="-mx-2 -my-2 inline-flex min-h-9 items-center gap-1.5 rounded-field px-2 transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:min-h-11"
              >
                <Mail aria-hidden className="size-3.5 shrink-0 text-text-secondary" />
                <span className="min-w-0 wrap-anywhere">{customer.email}</span>
              </a>
              <Verified at={customer.emailVerifiedAt} />
            </>,
          ],
          ["Joined", formatDateInSentence(customer.createdAt)],
          ["Account", <StatusBadge key="account" status={customer.accountStatus} />],
        ]}
      />
    </Card>
  );
}

function AddressesCard({ addresses }: { addresses: CustomerAddress[] }) {
  return (
    <Card>
      <CardTitle className="mb-4">Addresses</CardTitle>
      {addresses.length === 0 ? (
        <p className="text-sm text-text-secondary">No saved addresses yet.</p>
      ) : (
        <ul className="flex flex-col gap-4 text-sm">
          {addresses.map((address) => (
            <li key={address.id} className="wrap-anywhere not-first:border-t not-first:border-border not-first:pt-4">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {address.label ?? address.contactName}
                {address.isDefault && <Badge tone="info">Default</Badge>}
              </p>
              {address.label && <p>{address.contactName}</p>}
              <p>
                {[address.line1, address.line2, address.landmark].filter(Boolean).join(", ")}
                <br />
                {address.city} {address.pincode}
                <br />
                {STATES[address.stateCode]}
              </p>
              <p className="mt-2">
                <PhoneLink number={address.mobile} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ApplicationCard({ retailer }: { retailer: NonNullable<CustomerDetail["retailer"]> }) {
  return (
    <Card>
      <CardTitle className="mb-4">Retailer application</CardTitle>
      <KeyValueList
        rows={[
          ["Business", retailer.businessName],
          ["Approval", <StatusBadge key="approval" status={retailer.status} />],
          ["Submitted", formatDateInSentence(retailer.submittedAt)],
        ]}
      />
      <Link href={`/crm/retailers/view/?id=${retailer.profileId}`} className={`${buttonClass()} mt-4 w-full`}>
        Open application
      </Link>
    </Card>
  );
}

type OrdersProps = {
  customer: CustomerDetail;
  page: number;
  onPage: (page: number) => void;
  refetching: boolean;
  error?: ComponentProps<typeof LoadError>;
};

function Orders({ customer: { orders, orderCount }, page, onPage, refetching, error }: OrdersProps) {
  const top = useRef<HTMLDivElement>(null);
  const { can } = usePermissions();
  const count = orderCount.toLocaleString("en-IN");
  if (!orders || !can("orders.view")) {
    return (
      <Card>
        <CardTitle className="mb-4">Orders</CardTitle>
        <p>
          {count} {orderCount === 1 ? "order" : "orders"}
        </p>
        <p className="text-sm text-text-secondary">Your role can&apos;t open orders.</p>
      </Card>
    );
  }
  return (
    <div ref={top} className="scroll-mt-20">
      <DataTable
        label="Orders"
        columns={ORDER_COLUMNS}
        rows={orders.items}
        href={(order) => `/crm/orders/view/?id=${order.id}`}
        heading={
          <CardTitle>
            Orders <span className="font-normal text-text-secondary">{count}</span>
          </CardTitle>
        }
        refetching={refetching}
        error={error}
        empty={
          orders.total > 0 ? (
            <EmptyState
              title="This page is empty now."
              action={<Button onClick={() => onPage(1)}>Go to page 1</Button>}
            />
          ) : (
            <StackedEmptyState
              icon={ClipboardList}
              title="No orders yet."
              description="They appear here as soon as this customer buys."
            />
          )
        }
      />
      {!error && (
        <Pagination
          page={page}
          pageSize={orders.pageSize}
          total={orders.total}
          onPage={(next) => {
            onPage(next);
            top.current?.scrollIntoView();
          }}
        />
      )}
    </div>
  );
}

/** Read-only: who called, where their goods go and what they ordered. */
export function CustomerView() {
  const id = useSearchParams().get("id") ?? "";
  const [address, setPage] = useQueryState("page", parseAsInteger.withDefault(1));
  const page = Math.max(1, address); // someone may type 0
  const { data: me } = useMe();
  const { can } = usePermissions();
  const valid = UUID.test(id);
  const { data, error, isError, isFetching, refetch } = useQuery({
    queryKey: qk.crm.customer(id, page),
    queryFn: () => getCustomer(id, page),
    enabled: !!me && valid && can("customers.view"),
  });

  // another page of orders comes with the whole profile: the profile stays meanwhile, also when that page fails
  const [last, setLast] = useState<CustomerDetail>();
  if (data && data !== last) setLast(data);
  const customer = data === undefined && last?.id === id ? last : data;

  // the right may be gone since the login was last checked, and what was loaded before must go too
  const refused = !can("customers.view") || (error instanceof ApiError && error.code === "FORBIDDEN");

  // several customers are often open side by side
  const name = (!refused && customer?.name) || "Customer";
  useEffect(() => {
    document.title = `${name} | Siddhi Vinayak CRM`;
  }, [name]);

  if (!me) return <CustomerSkeleton />;
  if (refused) return <NotAllowed title="Customer" />;

  const back = { href: lastCustomerList(), label: "Customers" };
  const failure = isError
    ? {
        reference: error instanceof ApiError ? error.requestId : undefined,
        onRetry: () => void refetch(),
        retrying: isFetching,
      }
    : undefined;
  if (valid && customer === undefined && !failure) return <CustomerSkeleton />;
  if (!customer) {
    return (
      <>
        <PageHeader back={back} title="Customer" />
        <Card>
          {failure ? (
            <LoadError title="Couldn't load this customer." {...failure} />
          ) : (
            <EmptyState
              title={valid ? "This customer doesn't exist." : "This link doesn't lead to a customer."}
              description={valid ? "The account may be gone." : "Part of it may be missing."}
              action={
                <Link href="/crm/customers/" className={buttonClass()}>
                  All customers
                </Link>
              }
            />
          )}
        </Card>
      </>
    );
  }

  const { retailer } = customer;
  return (
    <>
      <PageHeader
        back={back}
        title={customer.name}
        badge={
          <>
            <BuyerTypeBadge type={customer.type} approval={retailer?.status} />
            {customer.accountStatus === "DISABLED" && <DisabledBadge />}
          </>
        }
        note={retailer?.businessName}
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {/* first on phones, where a support call needs the number and the address at once */}
        <div className="flex min-w-0 flex-col gap-4 lg:order-last">
          <ContactCard customer={customer} />
          <AddressesCard addresses={customer.addresses} />
          {retailer && <ApplicationCard retailer={retailer} />}
        </div>
        <div className="min-w-0 lg:col-span-2">
          <Orders
            customer={customer}
            page={page}
            onPage={(next) => void setPage(next === 1 ? null : next, { history: "push" })}
            refetching={data === undefined}
            // a failed refresh leaves the orders that are already there
            error={failure && data === undefined ? { title: "Couldn't load the orders.", ...failure } : undefined}
          />
        </div>
      </div>
    </>
  );
}
