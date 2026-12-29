import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { HistorySkeleton } from "./history-skeleton";
import { HistoryView } from "./history-view";

export const metadata: Metadata = { title: "Stock history" };

export default function StockHistoryPage() {
  return (
    <BrowserOnly fallback={<HistorySkeleton />}>
      <HistoryView />
    </BrowserOnly>
  );
}
