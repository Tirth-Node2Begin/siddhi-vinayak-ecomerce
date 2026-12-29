import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PurchasePage } from "../editor/purchase-page";
import { PurchaseSkeleton } from "../editor/purchase-skeleton";

export const metadata: Metadata = { title: "Purchase" };

export default function PurchaseViewPage() {
  return (
    <BrowserOnly fallback={<PurchaseSkeleton title="Purchase" />}>
      <PurchasePage />
    </BrowserOnly>
  );
}
