import type { Metadata } from "next";

import { AddressBook } from "@/components/address-book";
import { requireUser } from "@/lib/auth";
import { getAddresses } from "@/lib/orders";

export const metadata: Metadata = { title: "Your addresses", robots: { index: false } };

export default async function AddressesPage() {
  const user = await requireUser("/account/addresses");
  return <AddressBook addresses={getAddresses(user.id)} person={{ name: user.name, mobile: user.mobile ?? "" }} />;
}
