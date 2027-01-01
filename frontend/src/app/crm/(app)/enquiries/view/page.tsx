import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { EnquirySkeleton, EnquiryView } from "./enquiry-view";

export const metadata: Metadata = { title: "Enquiry" };

export default function EnquiryPage() {
  return (
    <BrowserOnly fallback={<EnquirySkeleton />}>
      <EnquiryView />
    </BrowserOnly>
  );
}
