import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { QUEUE_NOTE, RetailersList, RetailersTable } from "./retailers-list";

export const metadata: Metadata = { title: "Retailers" };

export default function RetailersPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Retailers" note={QUEUE_NOTE} />
          <div className="mb-4 h-11" />
          <RetailersTable empty={null} />
        </>
      }
    >
      <RetailersList />
    </BrowserOnly>
  );
}
