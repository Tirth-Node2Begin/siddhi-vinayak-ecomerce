import type { Metadata } from "next";

import { OrderView } from "@/components/order-view";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };

export default function Page() {
  return <OrderView />;
}
