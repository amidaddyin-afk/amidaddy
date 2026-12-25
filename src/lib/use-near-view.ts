"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * Turns true, once, when the element comes within about a screen of the
 * viewport. For work that only matters to visitors who scroll that far, such as
 * loading the sign-in library, so it does not compete with the first screen.
 */
export function useNearView(ref: RefObject<Element | null>) {
  const [near, setNear] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || near) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: "100% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, near]);

  return near;
}
