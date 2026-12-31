"use client";

import { Suspense, use, type ReactNode } from "react";
import { browser } from "react-dom";

function InBrowser({ children }: { children: ReactNode }) {
  use(browser());
  return children;
}

/** For parts that read the address. The built page holds the fallback; React fills the part in later, and by then
    its data can already be there, which would differ from any HTML made before. */
export function BrowserOnly({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <InBrowser>{children}</InBrowser>
    </Suspense>
  );
}
