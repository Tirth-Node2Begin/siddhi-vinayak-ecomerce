import type { Metadata } from "next";
import { fontClasses } from "@/lib/fonts";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: { default: "Siddhi Vinayak Power Solutions", template: "%s | Siddhi Vinayak Power Solutions" },
};

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={fontClasses}>
      <body>{children}</body>
    </html>
  );
}
