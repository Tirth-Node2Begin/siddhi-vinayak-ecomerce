import type { Metadata } from "next";

import { AddressBook } from "@/components/address-book";

export const metadata: Metadata = { title: "Your addresses", robots: { index: false } };

export default function Page() {
  return <AddressBook />;
}
