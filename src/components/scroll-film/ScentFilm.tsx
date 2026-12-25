"use client";

import Image from "next/image";
import { useRef } from "react";
import {
  motion,
  useScroll,
  useTransform,
  type MotionStyle,
  type MotionValue,
} from "framer-motion";
import type { Product } from "@/lib/data";
import ChapterFilm from "@/components/journey/ChapterFilm";
import GlassFilm from "@/components/scroll-film/GlassFilm";
import { setSkipAnimation } from "@/components/journey/motion-preference";
import { useJourneyMotion } from "@/components/journey/useJourneyMotion";

/**
 * The product page's scroll film.
 *
 * The section is several screens tall and its stage is `position: sticky`, so
 * the picture holds still while the visitor's scroll plays the campaign film
 * forwards and backwards. The three note tiers arrive over it in turn, each
 * with its own ingredients floating past beside the picture. In the last beat
 * all three are drawn into the bottle, and its name appears.
 *
 * Sticky, not a scroll hijack: wheel, touch and keyboard scrolling are the
 * browser's own, so nobody can get stuck in here.
 *
 * With reduced motion, or the "Skip animation" choice shared with Scent
 * School, the stage unpins and the same content reads as an ordinary page.
 */

/** Five beats in the clip, evenly spaced. See scripts/encode-scroll-films.mjs. */
const BEATS = 5;
/** Share of a beat spent arriving, and again leaving. */
const EDGE = 0.045;

/** Opacity of a beat across the whole film. The first starts on screen and
 *  the last stays there, so the section never opens or closes on nothing. */
function useBeatOpacity(progress: MotionValue<number>, index: number) {
  const start = index / BEATS;
  const end = (index + 1) / BEATS;
  const arrive = [start - EDGE / 2, start + EDGE];
  const leave = [end - EDGE, end - EDGE / 2];
  // The browser runs these natively on a scroll timeline. Stops must be in
  // order inside 0..1 or it throws, and must reach both ends or it drifts back
  // toward the element's resting opacity after the last one.
  const first = index === 0;
  const last = index === BEATS - 1;
  return useTransform(
    progress,
    [0, ...(first ? [] : arrive), ...(last ? [] : leave), 1],
    [
      first ? 1 : 0,
      ...(first ? [] : [0, 1]),
      ...(last ? [] : [1, 0]),
      last ? 1 : 0,
    ],
  );
}

type Tier = "top" | "heart" | "base";

/** `when` follows the skin test in the Scent School lesson on notes. */
const TIERS: { key: Tier; label: string; when: string }[] = [
  { key: "top", label: "Top notes", when: "The first minutes" },
  { key: "heart", label: "Heart notes", when: "After half an hour" },
  { key: "base", label: "Base notes", when: "Hours later" },
];

const cutoutUrl = (slug: string, tier: Tier) =>
  `/fragrances/${slug}/notes/${tier}-cutout.webp`;

export default function ScentFilm({
  product,
  captions,
}: {
  product: Product;
  /** One line per tier: how the top, heart and base read on skin. */
  captions?: [string, string, string];
}) {
  const { animate, reduce } = useJourneyMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const wordX = useTransform(scrollYProgress, [0, 1], ["12%", "-46%"]);
  const pictureScale = useTransform(
    scrollYProgress,
    [0, 0.12, 0.88, 1],
    [1.08, 1, 1, 1.05],
  );
  const openingOpacity = useBeatOpacity(scrollYProgress, 0);
  const openingY = useTransform(scrollYProgress, [0, 0.2], ["0vh", "-12vh"]);
  const closingOpacity = useBeatOpacity(scrollYProgress, BEATS - 1);
  // 1 while the ingredients circle the bottle, 0 once they are inside it. Slow
  // to start and quick at the end, the way something is pulled in.
  const out = useTransform(
    scrollYProgress,
    [0, 0.81, 0.86, 0.9, 0.935, 1],
    [1, 1, 0.82, 0.48, 0, 0],
  );
  const gathered = useTransform(
    scrollYProgress,
    [0, 0.915, 0.935, 1],
    [1, 1, 0, 0],
  );
  const glow = useTransform(
    scrollYProgress,
    [0, 0.88, 0.935, 0.985, 1],
    [0, 0, 1, 0.3, 0.3],
  );
  const nameOpacity = useTransform(
    scrollYProgress,
    [0, 0.925, 0.96, 1],
    [0, 0, 1, 1],
  );
  // Hidden outright, not only faded, so its link cannot be clicked or tabbed to
  // before it can be seen.
  const nameVisibility = useTransform(nameOpacity, (value) =>
    value > 0.3 ? "visible" : "hidden",
  );
  const nameY = useTransform(scrollYProgress, [0.925, 0.97], ["5vh", "0vh"]);
  const notes = {
    top: product.topNotes,
    heart: product.heartNotes,
    base: product.baseNotes,
  };

  return (
    <section
      ref={ref}
      className="scent-film"
      data-static={reduce || undefined}
      aria-label={`The story of ${product.name}, played by scrolling`}
    >
      <div className="scent-film-stage">
        <GlassFilm />
        <motion.p
          className="scent-film-word"
          aria-hidden="true"
          style={animate ? { x: wordX } : undefined}
        >
          {product.name}
        </motion.p>

        <div className="scent-film-picture">
          <motion.div
            className="scent-film-zoom"
            style={animate ? { scale: pictureScale } : undefined}
          >
            <ChapterFilm
              sameFrame
              basePath={`/fragrances/${product.slug}/scroll`}
              id="story"
              progress={scrollYProgress}
              alt={`${product.name} campaign film`}
            />
          </motion.div>
        </div>
        <div className="scent-film-veil" aria-hidden="true" />

        <motion.div
          className="scent-beat scent-beat--opening"
          style={animate ? { opacity: openingOpacity, y: openingY } : undefined}
        >
          <h2>{product.mood}.</h2>
          <p>Scroll to play the film.</p>
        </motion.div>

        {TIERS.map((tier, index) => (
          <NoteBeat
            key={tier.key}
            index={index + 1}
            progress={scrollYProgress}
            animate={animate}
            cutout={cutoutUrl(product.slug, tier.key)}
            label={tier.label}
            when={tier.when}
            notes={notes[tier.key]}
            caption={captions?.[index]}
          />
        ))}

        <motion.div
          className="scent-beat scent-beat--closing"
          style={animate ? { opacity: closingOpacity } : undefined}
        >
          <motion.div
            className="scent-finale"
            aria-hidden="true"
            style={
              animate
                ? ({ "--out": out, opacity: gathered } as MotionStyle)
                : undefined
            }
          >
            {TIERS.map((tier) => (
              <Image
                key={tier.key}
                className="scent-finale-cutout"
                data-tier={tier.key}
                src={cutoutUrl(product.slug, tier.key)}
                alt=""
                width={1100}
                height={960}
                sizes="(max-width: 900px) 60vw, 30vw"
              />
            ))}
          </motion.div>
          <motion.span
            className="scent-finale-glow"
            aria-hidden="true"
            style={animate ? { opacity: glow } : undefined}
          />
          <motion.div
            className="scent-beat-copy"
            style={
              animate
                ? { opacity: nameOpacity, y: nameY, visibility: nameVisibility }
                : undefined
            }
          >
            <h2>{product.name}</h2>
            <div>
              <p>
                {product.longevity} of wear. Best for{" "}
                {product.occasion.toLowerCase()}.
              </p>
              <a href="#bottle" className="scent-film-link">
                Choose your size
              </a>
            </div>
          </motion.div>
        </motion.div>

        <div className="scent-film-controls">
          <a href="#bottle">Skip to the bottle</a>
          <button
            type="button"
            aria-pressed={reduce}
            onClick={() => setSkipAnimation(!reduce)}
          >
            {reduce ? "Animation off" : "Turn animation off"}
          </button>
        </div>
        <motion.span
          className="scent-film-progress"
          aria-hidden="true"
          style={{ scaleX: scrollYProgress }}
        />
      </div>
    </section>
  );
}

/** One tier of notes: names, a line about them, and their ingredients. */
function NoteBeat({
  index,
  progress,
  animate,
  cutout,
  label,
  when,
  notes,
  caption,
}: {
  index: number;
  progress: MotionValue<number>;
  animate: boolean;
  cutout: string;
  label: string;
  /** When on skin this tier is what you smell. */
  when: string;
  notes: string[];
  caption?: string;
}) {
  const window = [(index - 0.15) / BEATS, (index + 1.1) / BEATS];
  const opacity = useBeatOpacity(progress, index);
  const copyY = useTransform(progress, window, ["9vh", "-9vh"]);
  // The ingredients travel further than the words. The difference in speed is
  // what reads as depth.
  const nearY = useTransform(progress, window, ["42vh", "-42vh"]);
  const nearRotate = useTransform(
    progress,
    window,
    index % 2 ? [-14, 10] : [14, -10],
  );

  return (
    <motion.article
      className="scent-beat scent-beat--notes"
      data-side={index % 2 ? "left" : "right"}
      style={animate ? { opacity } : undefined}
    >
      <motion.div
        className="scent-cutout"
        aria-hidden="true"
        style={animate ? { y: nearY, rotate: nearRotate } : undefined}
      >
        <Image
          src={cutout}
          alt=""
          width={1100}
          height={960}
          sizes="(max-width: 900px) 70vw, 40vw"
        />
      </motion.div>
      <motion.div
        className="scent-beat-copy"
        style={animate ? { y: copyY } : undefined}
      >
        <h3>
          {label} <span>{when}</span>
        </h3>
        <ul>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        {caption && <p>{caption}</p>}
      </motion.div>
    </motion.article>
  );
}
