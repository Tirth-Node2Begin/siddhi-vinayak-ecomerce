import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { InventoryList, InventoryTable } from "./inventory-list";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Inventory" />
          <div className="mb-4 h-11" />
          <InventoryTable empty={null} />
        </>
      }
    >
      <InventoryList />
    </BrowserOnly>
  );
}
