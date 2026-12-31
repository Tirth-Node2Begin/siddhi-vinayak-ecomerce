import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { PageHeader } from "@/components/crm/page-header";
import { ActivityList, ActivityTable } from "./activity-list";

export const metadata: Metadata = { title: "Activity log" };

export default function ActivityPage() {
  return (
    <BrowserOnly
      fallback={
        <>
          <PageHeader title="Activity log" />
          <div className="mb-4 h-11" />
          <ActivityTable empty={null} />
        </>
      }
    >
      <ActivityList />
    </BrowserOnly>
  );
}
