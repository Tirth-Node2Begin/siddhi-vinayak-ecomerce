import type { Metadata } from "next";

import { Checkout } from "@/components/checkout";
import { LoggedIn } from "@/components/logged-in";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <LoggedIn>
      <Checkout />
    </LoggedIn>
  );
}
