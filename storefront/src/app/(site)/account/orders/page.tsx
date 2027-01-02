import type { Metadata } from "next";
import Link from "next/link";
import { Package } from "lucide-react";

import { Empty, Panel } from "@/components/account-parts";
import { OrderList } from "@/components/order-list";
import { requireUser } from "@/lib/auth";
import { onDay } from "@/lib/dates";
import { getOrders } from "@/lib/orders";

export const metadata: Metadata = { title: "Your orders", robots: { index: false } };

export default async function OrdersPage() {
  await requireUser("/account/orders");
  const orders = await getOrders();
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
