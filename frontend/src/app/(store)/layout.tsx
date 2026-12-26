import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from "next/font/google";

import { SITE_ORIGIN } from "@/lib/site";
import "@/styles/store.css";

const sans = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: {
    default: "Siddhi Vinayak Power Solutions · Industrial electrical store",
    template: "%s · Siddhi Vinayak Power Solutions",
  },
  description:
    "Industrial lighting, wires and cables, fans, switchgear and panels for factories and contractors in Surat. GST invoice on every order. 24/7 support.",
  applicationName: "Siddhi Vinayak Power Solutions",
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#161616",
  width: "device-width",
  initialScale: 1,
};

export default function StoreRootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
