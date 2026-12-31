import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { VendorsList, VendorsTable } from "./vendors-list";

export const metadata: Metadata = { title: "Vendors" };

export default function VendorsPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Vendors" />
          <div className="mb-4 h-11" />
          <VendorsTable empty={null} />
        </>
      }
    >
      <VendorsList />
    </BrowserOnly>
  );
}
