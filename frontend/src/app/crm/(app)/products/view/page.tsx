import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { EditorSkeleton } from "../editor/editor-skeleton";
import { ProductPage } from "../editor/product-page";

export const metadata: Metadata = { title: "Product" };

export default function ProductViewPage() {
  return (
    <BrowserOnly fallback={<EditorSkeleton title="Product" />}>
      <ProductPage />
    </BrowserOnly>
  );
}
