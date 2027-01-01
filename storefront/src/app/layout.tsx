import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";

import { Providers } from "@/components/providers";

import "lenis/dist/lenis.css";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

export const metadata: Metadata = {
  title: {
    default: "Siddhi Vinayak Power Solutions | Industrial electrical supplier, Surat",
    template: "%s | Siddhi Vinayak Power Solutions",
  },
  description:
    "Cables, lighting, fans, coolers and panels for factories and contractors, plus switchyard, transformer and earthing work. Palsana, Surat.",
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={jakarta.variable}>
      <body className="font-sans antialiased">
        <a href="#main" className="btn btn-red fixed top-3 left-3 z-[60] -translate-y-24 focus:translate-y-0">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
