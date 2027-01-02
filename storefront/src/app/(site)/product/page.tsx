import type { Metadata } from "next";

import { ProductView } from "@/components/product-view";

/** /product/<slug>: one page for all products. backend/public-website/page.php puts in each one's title and description. */
export const metadata: Metadata = { title: "Product" };

export default function ProductPage() {
  return <ProductView />;
}
