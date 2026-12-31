"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/** Content has started passing under the bar. */
const ELEVATE_AT = 6;
/** Above this the bar always stays on screen. */
const REVEAL_AT = 120;
/** Smaller scrolls are trackpad noise, not a change of direction. */
const INTENT = 8;

/**
 * Sticky bar. See-through over the home hero, a frosted charcoal plate
 * everywhere else. It slides away while scrolling down and returns on the way
 * up, on keyboard focus, and stays put while one of its menus is open.
 */
export function StickyHeader({ children }: { children: React.ReactNode }) {
  const overHero = usePathname() === "/";
  const ref = useRef<HTMLElement>(null);
  const [elevated, setElevated] = useState(false);
  const [retracted, setRetracted] = useState(false);

  useEffect(() => {
    let previous = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setElevated(y > ELEVATE_AT);
      if (y <= REVEAL_AT || ref.current?.querySelector("[data-state=open]")) {
        previous = y;
        setRetracted(false);
        return;
      }
      // `previous` stays put under the threshold so a slow drag still adds up.
      if (Math.abs(y - previous) < INTENT) return;
      setRetracted(y > previous);
      previous = y;
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      ref={ref}
      data-plate={elevated || !overHero}
      data-retracted={retracted}
      onFocusCapture={() => setRetracted(false)}
      className="on-dark group/hdr sticky top-0 z-40 h-(--header-h) animate-drop text-white transition-transform duration-[420ms] ease-glide data-[retracted=true]:-translate-y-[calc(100%+4rem)]"
    >
      {/* The extra 4rem above clears the rail's glow. Two backdrops that cross-fade: a scrim over the hero, then the plate. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+40px)] bg-linear-to-b from-grey-950/75 to-transparent transition-opacity duration-500 group-data-[plate=true]/hdr:opacity-0"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-grey-950/95 opacity-0 backdrop-blur-xl backdrop-saturate-150 transition-opacity duration-500 group-has-[nav_[data-state=open]]/hdr:opacity-100 group-data-[plate=true]/hdr:opacity-100"
      />
      {children}
    </header>
  );
}
