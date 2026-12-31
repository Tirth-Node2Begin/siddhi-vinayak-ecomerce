import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { CustomerSkeleton } from "./customer-skeleton";
import { CustomerView } from "./customer-view";

export const metadata: Metadata = { title: "Customer" };

export default function CustomerPage() {
  return (
    <BrowserOnly fallback={<CustomerSkeleton />}>
      <CustomerView />
    </BrowserOnly>
  );
}
