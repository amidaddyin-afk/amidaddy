"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import ChapterFilm from "@/components/journey/ChapterFilm";
import GlassFilm from "@/components/scroll-film/GlassFilm";
import { useJourneyMotion } from "@/components/journey/useJourneyMotion";

export type ScentChapter = {
  slug: string;
  name: string;
  mood: string;
  notes: string;
  occasion: string;
};

/**
 * The homepage walk through the four fragrances. Each one holds the screen
 * while scrolling plays its film, then the next slides up over it.
 */
export default function ScentChapters({
  chapters,
}: {
  chapters: ScentChapter[];
}) {
  return (
    <section className="scent-chapters" aria-labelledby="scent-chapters-title">
      <h2 id="scent-chapters-title" className="scent-chapters-title">
        A closer look at each one.
      </h2>
      {chapters.map((chapter, index) => (
        <Chapter
          key={chapter.slug}
          chapter={chapter}
          side={index % 2 ? "right" : "left"}
        />
      ))}
    </section>
  );
}

function Chapter({
  chapter,
  side,
}: {
  chapter: ScentChapter;
  side: "left" | "right";
}) {
  const { animate, reduce } = useJourneyMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const copyY = useTransform(scrollYProgress, [0.2, 0.8], ["10vh", "-10vh"]);
  const cutoutY = useTransform(scrollYProgress, [0.1, 0.9], ["45vh", "-45vh"]);
  const cutoutRotate = useTransform(
    scrollYProgress,
    [0.1, 0.9],
    side === "left" ? [16, -12] : [-16, 12],
  );
  const wordX = useTransform(
    scrollYProgress,
    [0, 1],
    side === "left" ? ["18%", "-30%"] : ["-30%", "18%"],
  );

  return (
    <article
      ref={ref}
      className="scent-chapter"
      data-fragrance={chapter.slug}
      data-side={side}
      data-static={reduce || undefined}
    >
      <div className="scent-chapter-stage">
        <GlassFilm />
        <motion.p
          className="scent-film-word"
          aria-hidden="true"
          style={animate ? { x: wordX } : undefined}
        >
          {chapter.name}
        </motion.p>
        <div className="scent-film-picture">
          <ChapterFilm
            sameFrame
            basePath={`/fragrances/${chapter.slug}/scroll`}
            id="chapter"
            progress={scrollYProgress}
            alt={`${chapter.name} campaign film`}
          />
        </div>
        <div className="scent-film-veil" aria-hidden="true" />
        <motion.div
          className="scent-cutout"
          aria-hidden="true"
          style={animate ? { y: cutoutY, rotate: cutoutRotate } : undefined}
        >
          <Image
            src={`/fragrances/${chapter.slug}/notes/heart-cutout.webp`}
            alt=""
            width={1100}
            height={960}
            sizes="(max-width: 900px) 70vw, 34vw"
          />
        </motion.div>
        <motion.div
          className="scent-beat-copy"
          style={animate ? { y: copyY } : undefined}
        >
          <h3>{chapter.name}</h3>
          <p className="scent-chapter-mood">{chapter.mood}</p>
          <p>
            {chapter.notes}. Best for {chapter.occasion.toLowerCase()}.
          </p>
          <Link href={`/products/${chapter.slug}`} className="scent-film-link">
            Explore {chapter.name} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </motion.div>
      </div>
    </article>
  );
}
