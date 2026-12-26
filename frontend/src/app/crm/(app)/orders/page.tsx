import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { OrdersTable } from "@/components/crm/orders-table";
import { PageHeader } from "@/components/crm/page-header";
import { OrdersList } from "./orders-list";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Orders" />
          <div className="mb-4 h-11" />
          <OrdersTable empty={null} />
        </>
      }
    >
      <OrdersList />
    </BrowserOnly>
  );
}
