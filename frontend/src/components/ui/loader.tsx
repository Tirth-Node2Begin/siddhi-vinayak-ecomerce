"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

// Adapted from Kokonut UI "loader" (MIT, see THIRD-PARTY.md)
const RING = {
  background: "conic-gradient(transparent 20%, currentColor)",
  mask: "radial-gradient(farthest-side, transparent calc(100% - 4px), black calc(100% - 3px))",
};

/** For a page or a file that takes a while: "Preparing the invoice…". A list uses Skeleton instead. */
export function Loader({ text }: { text: string }) {
  // a short wait shows nothing at all
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), 400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-4 p-4 text-center">
      {late && (
        <>
          <span aria-hidden className="relative block size-14">
            {["inset-0", "inset-2.5 text-text-muted direction-reverse"].map((ring) => (
              <span
                key={ring}
                style={RING}
                className={cn("absolute animate-spin rounded-full motion-reduce:animate-pulse", ring)}
              />
            ))}
          </span>
          <p className="text-sm text-text-secondary">{text}</p>
        </>
      )}
    </div>
  );
}
