import type { Metadata } from "next";
import { VendorForm } from "./vendor-form";

export const metadata: Metadata = { title: "Add vendor" };

export default function NewVendorPage() {
  return <VendorForm />;
}
