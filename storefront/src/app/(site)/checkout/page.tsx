import { randomUUID } from "node:crypto";

import type { Metadata } from "next";

import { Checkout } from "@/components/checkout";
import { requireUser } from "@/lib/auth";
import { getAddresses } from "@/lib/orders";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  const user = await requireUser("/checkout");
  return <Checkout addresses={getAddresses(user.id)} business={user.business} gstin={user.gstin} person={{ name: user.name, mobile: user.mobile ?? "" }} orderKey={randomUUID()} />;
}
