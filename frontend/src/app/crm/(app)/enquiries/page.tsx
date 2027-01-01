import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { EnquiriesList, EnquiriesTable } from "./enquiries-list";

export const metadata: Metadata = { title: "Enquiries" };

export default function EnquiriesPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Enquiries" />
          <div className="mb-4 h-11" />
          <EnquiriesTable empty={null} />
        </>
      }
    >
      <EnquiriesList />
    </BrowserOnly>
  );
}
