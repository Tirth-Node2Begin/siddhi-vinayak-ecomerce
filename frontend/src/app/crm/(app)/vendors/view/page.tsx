import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { VendorSkeleton, VendorView } from "./vendor-view";

export const metadata: Metadata = { title: "Vendor" };

export default function VendorPage() {
  return (
    <BrowserOnly fallback={<VendorSkeleton />}>
      <VendorView />
    </BrowserOnly>
  );
}
