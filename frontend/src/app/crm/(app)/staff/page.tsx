import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { StaffList, StaffTable } from "./staff-list";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Staff" />
          <div className="mb-4 h-11" />
          <StaffTable empty={null} />
        </>
      }
    >
      <StaffList />
    </BrowserOnly>
  );
}
