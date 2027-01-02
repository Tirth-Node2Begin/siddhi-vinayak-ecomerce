"use client";

import { Package } from "lucide-react";
import Link from "next/link";

import { onDay } from "@/lib/dates";

import { Empty, Panel } from "./account-parts";
import { useAccount } from "./logged-in";
import { OrderList } from "./order-list";

export function AccountOrders() {
  const { orders } = useAccount();
  if (orders.length) return <OrderList orders={orders.map((o) => ({ number: o.number, status: o.status, items: o.items, to: o.address.city, day: onDay(o.placedAt) }))} />;
  return (
    <Panel title="No orders yet" icon={Package}>
      <Empty title="Orders you place will show here, with each step on the way.">
        <Link href="/products" className="btn btn-red rounded-full">
          See our products
        </Link>
      </Empty>
    </Panel>
  );
}
