import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { RetailerSkeleton } from "./retailer-skeleton";
import { RetailerView } from "./retailer-view";

export const metadata: Metadata = { title: "Retailer" };

export default function RetailerPage() {
  return (
    <BrowserOnly fallback={<RetailerSkeleton />}>
      <RetailerView />
    </BrowserOnly>
  );
}
