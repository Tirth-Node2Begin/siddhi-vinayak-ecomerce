import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { RoleSkeleton, RoleView } from "./role-view";

export const metadata: Metadata = { title: "Role" };

export default function RolePage() {
  return (
    <BrowserOnly fallback={<RoleSkeleton />}>
      <RoleView />
    </BrowserOnly>
  );
}
