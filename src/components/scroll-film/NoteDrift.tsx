"use client";

import Image from "next/image";
import { useRef } from "react";
import { m, useScroll, useTransform } from "framer-motion";
import { useJourneyMotion } from "@/components/journey/useJourneyMotion";

/**
 * One tier of a fragrance's ingredients, drifting past the edge of a section.
 * Decorative: it carries the film's world down the rest of the product page.
 * The parent section must be positioned, and clips whatever hangs outside it.
 */
export default function NoteDrift({
  slug,
  tier,
  side,
}: {
  slug: string;
  tier: "top" | "heart" | "base";
  side: "left" | "right";
}) {
  const { animate } = useJourneyMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const y = useTransform(scrollYProgress, [0, 1], ["24%", "-24%"]);
  const rotate = useTransform(
    scrollYProgress,
    [0, 1],
    side === "left" ? [-16, 12] : [16, -12],
  );
  return (
    <div ref={ref} className="note-drift" data-side={side} aria-hidden="true">
      <m.div style={animate ? { y, rotate } : undefined}>
        <Image
          src={`/fragrances/${slug}/notes/${tier}-cutout.webp`}
          alt=""
          width={1100}
          height={960}
          // Same as in ScentFilm, so the page downloads each cut-out once.
          sizes="(max-width: 900px) 70vw, 40vw"
        />
      </m.div>
    </div>
  );
}
