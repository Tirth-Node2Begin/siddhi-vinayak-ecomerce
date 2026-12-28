import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { EditorSkeleton } from "../editor/editor-skeleton";
import { ProductPage } from "../editor/product-page";

export const metadata: Metadata = { title: "Add product" };

export default function NewProductPage() {
  return (
    <BrowserOnly fallback={<EditorSkeleton title="Add product" />}>
      <ProductPage create />
    </BrowserOnly>
  );
}
