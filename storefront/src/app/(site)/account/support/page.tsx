import type { Metadata } from "next";

import { AccountSupport } from "@/components/account-support";

export const metadata: Metadata = { title: "Support", robots: { index: false } };

export default function Page() {
  return <AccountSupport />;
}
