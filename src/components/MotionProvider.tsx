"use client";

import type { ReactNode } from "react";
import { LazyMotion, domAnimation } from "framer-motion";

/**
 * Animation features for every `m.*` element on the site. `domAnimation` leaves
 * out drag and layout animation, which only the bag drawer and the set builder
 * use; those two load the rest themselves, so other pages never download it.
 */
export default function MotionProvider({ children }: { children: ReactNode }) {
  return <LazyMotion features={domAnimation}>{children}</LazyMotion>;
}
