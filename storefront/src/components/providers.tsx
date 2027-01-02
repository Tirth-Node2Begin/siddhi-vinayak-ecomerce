"use client";

import { ReactLenis, useLenis } from "lenis/react";
import { domMax, LazyMotion, MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

/** Without this, a wheel glide still running when the page changes pulls the new page down. Next has set the scroll by now. */
function StopGlideOnPageChange() {
  const pathname = usePathname();
  const lenis = useLenis();
  useLayoutEffect(() => lenis?.reset(), [lenis, pathname]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <ReactLenis root options={{ lerp: 0.12, smoothWheel: true, syncTouch: false, anchors: true }}>
          {children}
          {/* After the page, so that its effect runs after Next's. */}
          <StopGlideOnPageChange />
        </ReactLenis>
      </MotionConfig>
    </LazyMotion>
  );
}
