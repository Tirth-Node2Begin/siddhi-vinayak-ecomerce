import { ArrowRight, LayoutGrid, Truck } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { QuickTiles } from "@/components/account-nav";
import { Panel, StatusBadge } from "@/components/account-parts";
import { DefaultAddress } from "@/components/address-book";
import { OrderTrack } from "@/components/order-track";
import { ProfileCard } from "@/components/profile-form";
import { requireUser } from "@/lib/auth";
import { atTime, onDay } from "@/lib/dates";
import { isOpen } from "@/lib/order-status";
import { getAddresses, getOrders } from "@/lib/orders";

export const metadata: Metadata = { title: "Your profile", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireUser();
  const orders = getOrders(user.id);
  const open = orders.filter((o) => isOpen(o.status));
  const current = open[0];
  const addresses = getAddresses(user.id);

  return (
    <div className="grid grid-cols-1 gap-4">
      <ProfileCard user={user} hasAddress={addresses.length > 0} />

      {current ? (
        <Panel
          title={`Order ${current.number}`}
          icon={Truck}
          actions={
            <>
              <StatusBadge status={current.status} />
              <Link href={`/account/orders/${current.number}`} className="pill">
                Open order
                <ArrowRight size={16} strokeWidth={2} />
              </Link>
            </>
          }
        >
          <OrderTrack status={current.status} stamps={current.log.map((e) => ({ ...e, day: onDay(e.at), time: atTime(e.at) }))} />
        </Panel>
      ) : (
        <section className="on-red relative flex min-h-[280px] items-end overflow-clip rounded-band bg-red-900">
          <Image src="/images/reels.jpg" alt="" fill sizes="(min-width: 960px) 70vw, 100vw" className="object-cover object-[50%_62%]" />
          <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(59_9_9/0.95),rgb(59_9_9/0.2)_80%)]" />
          <div className="relative p-5 min-[960px]:p-7">
            <h2 className="h-section">{orders.length ? "Ready for the next order?" : "Start your first order"}</h2>
            <Link href="/products" className="btn btn-red mt-5 rounded-full">
              See our products
            </Link>
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2 [&>section]:flex [&>section]:flex-col">
        <DefaultAddress address={addresses[0]} total={addresses.length} person={{ name: user.name, mobile: user.mobile ?? "" }} />
        <Panel title="Quick actions" icon={LayoutGrid}>
          <QuickTiles active={open.length} orders={orders.length} />
        </Panel>
      </div>
    </div>
  );
}
