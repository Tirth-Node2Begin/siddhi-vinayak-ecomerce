import type { Metadata } from "next";

import { AccountSecurity } from "@/components/account-security";

export const metadata: Metadata = { title: "Security", robots: { index: false } };

export default function Page() {
  return <AccountSecurity />;
}
