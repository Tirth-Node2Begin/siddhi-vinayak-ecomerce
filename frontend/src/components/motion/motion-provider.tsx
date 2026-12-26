"use client";

import { LazyMotion, MotionConfig, domAnimation } from "motion/react";

/**
 * Motion with the small `m` component (~5 KB first load). `strict` throws if
 * someone imports the full `motion.*` by mistake; reducedMotion="user" turns
 * transform animations off for people who ask for less motion.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
