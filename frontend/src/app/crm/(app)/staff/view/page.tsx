import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { StaffSkeleton, StaffView } from "./staff-view";

export const metadata: Metadata = { title: "Staff member" };

export default function StaffMemberPage() {
  return (
    <BrowserOnly fallback={<StaffSkeleton />}>
      <StaffView />
    </BrowserOnly>
  );
}
