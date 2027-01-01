import { MapPin, ReceiptText, Truck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { Facts, Panel, StatusBadge } from "@/components/account-parts";
import { AddressLines } from "@/components/address-form";
import { Thumb } from "@/components/cart-parts";
import { CopyButton } from "@/components/copy-button";
import { CancelOrder, OrderAgain, PlacedBanner } from "@/components/order-actions";
import { OrderTrack } from "@/components/order-track";
import { amount } from "@/data/store";
import { requireUser } from "@/lib/auth";
import { atTime, onDay } from "@/lib/dates";
import { canCancel } from "@/lib/order-status";
import { getOrder } from "@/lib/orders";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: PageProps<"/account/orders/[number]">) {
  const { number } = await params;
  const user = await requireUser(`/account/orders/${number}`);
  const order = getOrder(user.id, number);
  if (!order) notFound();
  const fresh = (await searchParams).placed === "1" && order.status === "placed";

  return (
    <div className="grid grid-cols-1 gap-4">
      {fresh && <PlacedBanner number={order.number} />}

      <section aria-label="Order" className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 rounded-band border border-line bg-panel p-5 min-[960px]:p-7">
        <div>
          <StatusBadge status={order.status} />
          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h2 className="text-[clamp(1.75rem,1.3rem+1.6vw,2.5rem)] leading-none font-light tracking-[-0.03em]">{order.number}</h2>
            <CopyButton text={order.number} label="order number" />
          </div>
          <p className="mt-3 text-[15px] text-ink-2">
            Placed {onDay(order.log[0]!.at)}, {order.items.length} {order.items.length === 1 ? "product" : "products"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCancel(order.status) && <CancelOrder number={order.number} />}
          <OrderAgain items={order.items} />
        </div>
      </section>

      <Panel title="Where it is" icon={Truck}>
        <OrderTrack status={order.status} stamps={order.log.map((e) => ({ ...e, day: onDay(e.at), time: atTime(e.at) }))} />
      </Panel>

      <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
        <Panel title="What you ordered" icon={ReceiptText}>
          <ul className="divide-y divide-line rounded-card border border-line bg-card px-4">
            {order.items.map((i, n) => (
              <li key={n} className="flex items-center gap-4 py-3.5">
                <Thumb id={i.id} className="size-14 rounded-control" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{i.name}</span>
                  {(i.label || i.note) && <span className="block text-sm break-words text-ink-2">{[i.label, i.note].filter(Boolean).join(", ")}</span>}
                </span>
                <span className="flex-none font-semibold tabular-nums">{amount(i.qty, i.unit)}</span>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={order.gstin ? "Delivery and billing" : "Delivery"} icon={MapPin}>
          <div className="grid gap-3">
            <div className="rounded-card border border-line bg-card p-5">
              <h3 className="mb-2 font-bold tracking-tight">{order.address.label}</h3>
              <AddressLines a={order.address} />
            </div>
            {order.gstin && (
              <Facts
                rows={[
                  ["Billed to", order.business],
                  ["GSTIN", order.gstin],
                ]}
              />
            )}
            {order.note && (
              <div className="rounded-card bg-card p-5">
                <h3 className="caps mb-2">Your note</h3>
                <p className="text-[15px] leading-relaxed break-words whitespace-pre-line">{order.note}</p>
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
