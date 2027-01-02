"use client";

import { MapPin, ReceiptText, Truck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { amount } from "@/data/store";
import { Refused } from "@/lib/api";
import { atTime, onDay } from "@/lib/dates";
import { getOrder, type Order } from "@/lib/orders";

import { Empty, Facts, Panel, StatusBadge } from "./account-parts";
import { AddressLines } from "./address-form";
import { Thumb } from "./cart-parts";
import { CopyButton } from "./copy-button";
import { useAccount } from "./logged-in";
import { CancelOrder, OrderAgain, PlacedBanner } from "./order-actions";
import { OrderTrack } from "./order-track";

/** One order: /account/orders/view?number=SV-000123, and ?placed=1 right after ordering. */
export function OrderView() {
  const query = useSearchParams();
  const { order, failed, retry } = useOrder(query.get("number") ?? "");
  if (failed) return <NoAnswer retry={retry} />;
  if (order === undefined) return <div className="min-h-96" aria-busy />;
  if (!order) return <NoOrder />;
  const fresh = query.get("placed") === "1" && order.status === "placed";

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
            Placed {onDay(order.placedAt)}, {order.items.length} {order.items.length === 1 ? "product" : "products"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.canCancel && <CancelOrder number={order.number} />}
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
              <h3 className="mb-2 font-bold tracking-tight">Deliver to</h3>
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

/** From the account's list, or from the API when it isn't there. `null`: there is no such order. */
function useOrder(number: string) {
  const { orders } = useAccount();
  const listed = orders.find((o) => o.number === number);
  const [other, setOther] = useState<{ number: string; order: Order | null; failed?: boolean }>();
  const [tries, setTries] = useState(0);
  const missing = !listed && number !== "";
  // `orders` is new after every change, such as a cancellation.
  useEffect(() => {
    if (!missing) return;
    let gone = false;
    getOrder(number)
      .then((order) => ({ number, order }))
      .catch((e) => {
        const refused = e instanceof Refused && e.status >= 400 && e.status < 500 && e.status !== 429;
        if (!refused) console.error("The website API did not answer:", e);
        return { number, order: null, failed: !refused };
      })
      .then((answer) => !gone && setOther(answer));
    return () => void (gone = true);
  }, [missing, number, orders, tries]);

  const retry = () => {
    setOther(undefined);
    setTries(tries + 1);
  };
  if (listed || !missing) return { order: listed ?? null, failed: false, retry };
  const answer = other?.number === number ? other : undefined;
  return { order: answer?.order, failed: answer?.failed ?? false, retry };
}

function NoAnswer({ retry }: { retry: () => void }) {
  return (
    <Panel title="This order can't be opened right now" icon={ReceiptText}>
      <Empty title="Try again in a minute.">
        <button type="button" onClick={retry} className="btn btn-red rounded-full">
          Try again
        </button>
      </Empty>
    </Panel>
  );
}

function NoOrder() {
  return (
    <Panel title="Order not found" icon={ReceiptText}>
      <Empty title="This order isn't in your account.">
        <Link href="/account/orders" className="btn btn-red rounded-full">
          Your orders
        </Link>
      </Empty>
    </Panel>
  );
}
