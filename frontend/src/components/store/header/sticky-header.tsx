"use client";

import { useEffect, useState } from "react";

/**
 * Sticky header shell: gains a soft shadow and a slimmer main bar once the
 * page scrolls. On phones the category row tucks away while stuck.
 */
export function StickyHeader({ children }: { children: React.ReactNode }) {
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      data-stuck={stuck}
      className="group/hdr sticky top-0 z-40 bg-white transition-shadow duration-300 ease-brand data-[stuck=true]:shadow-sticky"
    >
      {children}
    </header>
  );
}
