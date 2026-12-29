import type { Metadata } from "next";
import { BrowserOnly } from "@/components/crm/browser-only";
import { SettingsSkeleton, SettingsView } from "./settings-view";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <BrowserOnly fallback={<SettingsSkeleton />}>
      <SettingsView />
    </BrowserOnly>
  );
}
