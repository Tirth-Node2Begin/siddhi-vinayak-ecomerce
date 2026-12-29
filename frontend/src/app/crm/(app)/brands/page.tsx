import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { BrandsList, BrandsTable } from "./brands-list";

export const metadata: Metadata = { title: "Brands" };

export default function BrandsPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Brands" />
          <div className="mb-4 h-11" />
          <BrandsTable empty={null} />
        </>
      }
    >
      <BrandsList />
    </BrowserOnly>
  );
}
