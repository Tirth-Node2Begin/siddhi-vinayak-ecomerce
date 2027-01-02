"use client";

import { ArrowRight, PackageSearch, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { isOpen, type Status } from "@/lib/order-status";
import { orderPage } from "@/lib/orders";

import { Empty, Panel, StatusBadge } from "./account-parts";
import { Thumb } from "./cart-parts";

export type OrderCard = { number: string; status: Status; day: string; to: string; items: { id: string; name: string; qty: number }[] };

const FILTERS: { label: string; match: (s: Status) => boolean }[] = [
  { label: "All", match: () => true },
  { label: "On the way", match: isOpen },
  { label: "Delivered", match: (s) => s === "delivered" },
  { label: "Cancelled", match: (s) => s === "cancelled" },
];

export function OrderList({ orders }: { orders: OrderCard[] }) {
  const [filter, setFilter] = useState(0);
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const shown = orders.filter((o) => FILTERS[filter]!.match(o.status) && (!term || `${o.number} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(term)));

  return (
    <Panel
      title={`${shown.length} of ${orders.length} ${orders.length === 1 ? "order" : "orders"}`}
      icon={PackageSearch}
      actions={
        <div role="group" aria-label="Show" className="no-scrollbar flex gap-2 overflow-x-auto">
          {FILTERS.map((f, i) => (
            <button key={f.label} type="button" aria-pressed={filter === i} onClick={() => setFilter(i)} className={`pill flex-none px-4 ${filter === i ? "pill-on chosen" : ""}`}>
              {f.label}
            </button>
          ))}
        </div>
      }
    >
      <label className="relative mb-3 block">
        <Search size={18} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-3" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search orders" placeholder="Order number or product" className="h-13 w-full rounded-card border border-line-strong bg-card pr-4 pl-11 placeholder:text-ink-3 focus-visible:border-ink focus-visible:shadow-[inset_0_0_0_1px_var(--color-ink)] focus-visible:outline-none!" />
      </label>

      {shown.length ? (
        <div className="overflow-clip rounded-card border border-line bg-card">
          <div aria-hidden className={`caps border-b border-line bg-panel py-3 max-md:hidden ${COLUMNS}`}>
            <span>Order</span>
            <span>Products</span>
            <span className="max-[1239px]:hidden">Delivers to</span>
            <span>Status</span>
          </div>
          <ul className="divide-y divide-line">
            {shown.map((o) => (
              <li key={o.number}>
                <OrderRow order={o} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <Empty title="No orders match that">
          <button
            type="button"
            onClick={() => {
              setFilter(0);
              setQuery("");
            }}
            className="pill"
          >
            Show all orders
          </button>
        </Empty>
      )}
    </Panel>
  );
}

/** The address only has room on wide screens. Both widths in px: Tailwind can't put `md` (in rem) and `min-[1240px]` in order. */
const COLUMNS = "grid items-center gap-x-5 px-4 min-[768px]:grid-cols-[100px_1fr_112px_20px] md:px-5 min-[1240px]:grid-cols-[112px_1fr_110px_120px_20px]";

/** A table line on desktop. On phones the products move under the order number. */
function OrderRow({ order: o }: { order: OrderCard }) {
  const names = o.items.map((i) => i.name);
  return (
    <Link href={orderPage(o.number)} className={`group grid-cols-[1fr_auto] gap-y-3.5 py-4 transition-colors hover:bg-raised focus-visible:-outline-offset-2 ${COLUMNS}`}>
      <span>
        <span className="block font-bold tracking-tight">{o.number}</span>
        <span className="block text-sm text-ink-2">{o.day}</span>
      </span>
      <span className="flex min-w-0 items-center gap-3.5 max-md:order-3 max-md:col-span-2">
        <span className="flex flex-none">
          {o.items.slice(0, 3).map((i, n) => (
            <Thumb key={n} id={i.id} className={`-ml-5 size-13 rounded-control border-2 border-card first:ml-0 ${n === 2 ? "md:max-[1239px]:hidden" : ""}`} />
          ))}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{names[0]}</span>
          <span className="block truncate text-sm text-ink-2">{names.length > 1 ? `and ${names.length - 1} more` : "1 product"}</span>
        </span>
      </span>
      <span className="truncate text-[15px] text-ink-2 max-[1239px]:hidden">{o.to}</span>
      <span>
        <StatusBadge status={o.status} />
      </span>
      <ArrowRight size={18} strokeWidth={1.75} className="text-ink-3 transition-transform group-hover:translate-x-1 group-hover:text-ink max-md:hidden" />
    </Link>
  );
}
