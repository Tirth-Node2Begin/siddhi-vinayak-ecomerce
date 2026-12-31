import type { Metadata } from "next";

import { SavedProducts } from "@/components/saved-products";

export const metadata: Metadata = { title: "Saved products", robots: { index: false } };

export default function SavedPage() {
  return <SavedProducts />;
}
