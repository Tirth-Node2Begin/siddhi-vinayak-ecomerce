"use client";

import { ReactLenis } from "lenis/react";
import { domMax, LazyMotion, MotionConfig } from "motion/react";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <ReactLenis root options={{ lerp: 0.12, smoothWheel: true, syncTouch: false, anchors: true }}>
          {children}
        </ReactLenis>
      </MotionConfig>
    </LazyMotion>
  );
}
