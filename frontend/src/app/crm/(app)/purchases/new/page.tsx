import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PurchasePage } from "../editor/purchase-page";
import { PurchaseSkeleton } from "../editor/purchase-skeleton";

export const metadata: Metadata = { title: "Add purchase" };

export default function NewPurchasePage() {
  return (
    <BrowserOnly fallback={<PurchaseSkeleton title="Add purchase" />}>
      <PurchasePage create />
    </BrowserOnly>
  );
}
