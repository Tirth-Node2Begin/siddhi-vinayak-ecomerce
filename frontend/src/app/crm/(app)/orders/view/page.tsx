import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { OrderSkeleton } from "./order-skeleton";
import { OrderView } from "./order-view";

export const metadata: Metadata = { title: "Order" };

export default function OrderPage() {
  return (
    <BrowserOnly fallback={<OrderSkeleton />}>
      <OrderView />
    </BrowserOnly>
  );
}
