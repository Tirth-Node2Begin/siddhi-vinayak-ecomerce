import type { Metadata } from "next";
import { HomeLink } from "@/components/home-link";
import { fontClasses } from "@/lib/fonts";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Page not found | Siddhi Vinayak Power Solutions",
  icons: "/crm/icon.svg",
};

export default function GlobalNotFound() {
  return (
    <html lang="en-IN" className={fontClasses}>
      <body>
        <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-6">
          <h1 className="text-3xl leading-tight font-semibold">This page doesn&apos;t exist</h1>
          <p className="text-text-secondary">The address may be wrong, or the page was removed.</p>
          <p>
            <HomeLink />
          </p>
        </main>
      </body>
    </html>
  );
}
