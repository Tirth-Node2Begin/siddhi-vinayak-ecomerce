import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { ProductsList, ProductsTable } from "./products-list";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Products" />
          <div className="mb-4 h-11" />
          <ProductsTable empty={null} />
        </>
      }
    >
      <ProductsList />
    </BrowserOnly>
  );
}
