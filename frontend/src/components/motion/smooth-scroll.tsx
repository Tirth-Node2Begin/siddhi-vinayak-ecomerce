"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ReactLenis, useLenis } from "lenis/react";
import "lenis/dist/lenis.css";

function ScrollToTopOnRouteChange() {
  const pathname = usePathname();
  const lenis = useLenis();
  useEffect(() => {
    lenis?.scrollTo(0, { immediate: true });
    // Only when the path changes, not when search params change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return null;
}

/**
 * Radix dialogs and sheets lock page scrolling by setting
 * `data-scroll-locked` on <body>. Lenis listens to the wheel on its own, so
 * pause it while a lock is in place; otherwise the page scrolls under an
 * open cart drawer.
 */
function PauseWhileScrollLocked() {
  const lenis = useLenis();
  useEffect(() => {
    if (!lenis) return;
    const sync = () => {
      if (document.body.hasAttribute("data-scroll-locked")) lenis.stop();
      else lenis.start();
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });
    return () => observer.disconnect();
  }, [lenis]);
  return null;
}

/**
 * Lenis smooth wheel scrolling for store pages only (frontend.md §9.3).
 * Touch devices keep native scrolling; reduced-motion users get native
 * scrolling too (Lenis respects the setting by default).
 * Anything that scrolls inside the page must carry `data-lenis-prevent`.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  return (
    <ReactLenis root options={{ lerp: 0.12, smoothWheel: true, syncTouch: false, anchors: { offset: -104 } }}>
      <ScrollToTopOnRouteChange />
      <PauseWhileScrollLocked />
      {children}
    </ReactLenis>
  );
}
