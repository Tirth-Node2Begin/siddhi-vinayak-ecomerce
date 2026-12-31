import { LucideProvider } from "lucide-react";
import type { Metadata } from "next";
import { menuScript } from "@/components/crm/menu";
import { MotionProvider } from "@/components/motion/motion-provider";
import { Toaster } from "@/components/ui/toaster";
import { themeScript } from "@/lib/crm-theme";
import { fontClasses } from "@/lib/fonts";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: { default: "CRM", template: "%s | Siddhi Vinayak CRM" },
  robots: { index: false, follow: false },
};

export default function CrmLayout({ children }: LayoutProps<"/crm">) {
  return (
    // the scripts below may add a class before React starts
    <html lang="en-IN" className={`crm ${fontClasses}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + menuScript }} />
      </head>
      <body>
        <LucideProvider strokeWidth={1.75}>
          <MotionProvider>{children}</MotionProvider>
          <Toaster />
        </LucideProvider>
      </body>
    </html>
  );
}
