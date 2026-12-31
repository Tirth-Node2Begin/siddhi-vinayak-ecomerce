import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { RolesList, RolesTable } from "./roles-list";

export const metadata: Metadata = { title: "Roles" };

export default function RolesPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Roles" />
          <div className="mb-4 h-11" />
          <RolesTable empty={null} />
        </>
      }
    >
      <RolesList />
    </BrowserOnly>
  );
}
