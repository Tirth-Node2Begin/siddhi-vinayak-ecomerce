import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { PurchasesList, PurchasesTable } from "./purchases-list";

export const metadata: Metadata = { title: "Purchases" };

export default function PurchasesPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Purchases" />
          <div className="mb-4 h-11" />
          <PurchasesTable empty={null} />
        </>
      }
    >
      <PurchasesList />
    </BrowserOnly>
  );
}
