import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { CustomersList, CustomersTable } from "./customers-list";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Customers" />
          <div className="mb-4 h-11" />
          <CustomersTable empty={null} />
        </>
      }
    >
      <CustomersList />
    </BrowserOnly>
  );
}
