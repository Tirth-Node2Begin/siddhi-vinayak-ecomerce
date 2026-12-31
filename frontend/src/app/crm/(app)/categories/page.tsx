import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { CategoriesList } from "./categories-list";
import { CategoriesTable } from "./categories-table";

export const metadata: Metadata = { title: "Categories" };

export default function CategoriesPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Categories" />
          <div className="mb-4 h-11" />
          <CategoriesTable empty={null} />
        </>
      }
    >
      <CategoriesList />
    </BrowserOnly>
  );
}
