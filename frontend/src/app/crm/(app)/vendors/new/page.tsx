import type { Metadata } from "next";
import { PageHeader } from "@/components/crm/page-header";
import { VendorForm } from "./vendor-form";

export const metadata: Metadata = { title: "Add vendor" };

export default function NewVendorPage() {
  return (
    <>
      <PageHeader
        back={{ href: "/crm/vendors/", label: "Vendors" }}
        title="Add vendor"
        note="Only the name is needed. The rest can wait."
      />
      <VendorForm />
    </>
  );
}
