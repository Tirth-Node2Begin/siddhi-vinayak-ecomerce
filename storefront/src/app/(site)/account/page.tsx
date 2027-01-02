import type { Metadata } from "next";

import { AccountHome } from "@/components/account-home";

export const metadata: Metadata = { title: "Your profile", robots: { index: false } };

export default function Page() {
  return <AccountHome />;
}
