"use client";

import { ArrowRight, Boxes, ClipboardList, Store, Truck } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ChartCard } from "@/components/charts/chart-card";
import { AttentionList } from "@/components/crm/attention-list";
import { BrowserOnly } from "@/components/crm/browser-only";
import { OrdersTable } from "@/components/crm/orders-table";
import { PageHeader } from "@/components/crm/page-header";
import { StatTile } from "@/components/crm/stat-tile";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { LoadError, StackedEmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/hooks/use-dashboard";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/cn";
import { newOrdersLamp, stockLamp, waitingLamp } from "./lamps";
import { Sales, SalesCharts } from "./sales";

const RingChart = dynamic(() => import("@/components/charts/ring-chart").then((file) => file.RingChart), {
  ssr: false,
  loading: () => <Skeleton className="h-44" />,
});

const TO_CONFIRM = "/crm/orders/?status=PLACED";

const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" });
const longDate = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "full" });

function Greeting() {
  const { data: me } = useMe();
  if (!me) {
    return (
      <PageHeader
        title={
          <>
            <span className="sr-only">Dashboard</span>
            <Skeleton className="my-0.5 h-6.5 w-60 md:h-7.5" />
          </>
        }
        note={<Skeleton className="h-6 w-48" />}
      />
    );
  }
  // only now, in the browser: the built page doesn't know the time
  const now = new Date();
  const time = Number(hour.format(now));
  const greeting = time < 12 ? "Good morning" : time < 17 ? "Good afternoon" : "Good evening";
  return <PageHeader title={`${greeting}, ${me.name.split(" ")[0]}`} note={longDate.format(now)} />;
}

export function Dashboard() {
  const { can } = usePermissions();
  const { data: now, isError, isFetching, refetch } = useDashboard();

  if (!now && isError) {
    return (
      <>
        <Greeting />
        <Card>
          <LoadError title="Couldn't load the dashboard." onRetry={refetch} retrying={isFetching} />
        </Card>
      </>
    );
  }

  const seesOrders = can("orders.view");
  const { newOrders, toDispatch, retailersWaiting, lowStock, openOrders, sales, recentOrders } = now ?? {};
  const steps = openOrders && [
    { label: "To confirm", value: openOrders.toConfirm, href: TO_CONFIRM },
    { label: "To pack", value: openOrders.toPack, href: "/crm/orders/?status=CONFIRMED" },
    { label: "To dispatch", value: openOrders.toDispatch, href: "/crm/orders/?status=PACKED" },
    { label: "On the way", value: openOrders.onTheWay, href: "/crm/orders/?status=DISPATCHED,OUT_FOR_DELIVERY" },
  ];
  const open = steps?.reduce((sum, step) => sum + step.value, 0);

  return (
    <>
      <Greeting />

      <div className="mb-8 grid grid-cols-2 gap-4 max-md:[&>:last-child:nth-child(odd)]:col-span-2 md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
        {seesOrders && (
          <>
            <StatTile
              inverse
              icon={ClipboardList}
              label="New orders today"
              value={newOrders?.today}
              lamp={newOrders && newOrdersLamp(newOrders.toConfirm)}
              // the lamp's orders while there are any: one of them can be from yesterday
              href={newOrders?.toConfirm || !sales ? TO_CONFIRM : `/crm/orders/?from=${sales.to}&to=${sales.to}`}
            />
            <StatTile
              icon={Truck}
              label="To dispatch"
              value={toDispatch?.count}
              lamp={toDispatch && waitingLamp("packed", toDispatch.oldestPackedAt, 2)}
              href="/crm/orders/?status=PACKED"
            />
          </>
        )}
        {can("customers.view") && (
          <StatTile
            icon={Store}
            label="Retailers waiting"
            value={retailersWaiting?.count}
            lamp={retailersWaiting && waitingLamp("applied", retailersWaiting.oldestSubmittedAt, 3)}
            href="/crm/retailers/?status=PENDING"
          />
        )}
        {can("catalog.view") && (
          <StatTile
            icon={Boxes}
            label="Low stock"
            value={lowStock && lowStock.low + lowStock.out}
            lamp={lowStock && stockLamp(lowStock)}
            href="/crm/inventory/?stock=low"
          />
        )}
      </div>

      {/* what waits comes first in the document, for phones and screen readers; wide windows show it on the right */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className={cn("flex flex-col", seesOrders ? "lg:col-start-3 lg:row-start-1" : "lg:col-span-3")}>
          <CardTitle className="mb-2">Needs attention</CardTitle>
          <AttentionList />
        </Card>
        {seesOrders && (
          <>
            <div className="grid min-w-0 lg:col-start-3 lg:row-start-2">
              <ChartCard
                compact
                title="Open orders"
                loading={!steps}
                empty={open === 0 ? "No open orders." : undefined}
              >
                <RingChart name="open orders" step="Step" data={steps ?? []} />
              </ChartCard>
            </div>
            <BrowserOnly fallback={<SalesCharts />}>
              <Sales />
            </BrowserOnly>
          </>
        )}
      </div>

      {seesOrders && (
        <div className="mt-8">
          <OrdersTable
            rows={recentOrders}
            heading={
              <>
                <CardTitle>Recent orders</CardTitle>
                <Link href="/crm/orders/" className={cn(buttonClass({ variant: "ghost", size: "sm" }), "-mr-4")}>
                  All orders
                  <ArrowRight aria-hidden className="size-4" />
                </Link>
              </>
            }
            empty={
              <StackedEmptyState
                icon={ClipboardList}
                title="No orders yet."
                description="They appear here as soon as someone buys."
              />
            }
          />
        </div>
      )}
    </>
  );
}
