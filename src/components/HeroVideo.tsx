"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import {
  fragranceFilmUrl,
  hasPageLoaded,
  subscribeToPageLoad,
} from "@/lib/fragrance-film";

/**
 * True when it is reasonable to download an autoplaying background loop.
 * Evaluated on the client only — `useSyncExternalStore` returns the server
 * snapshot (false) during SSR and hydration, so the markup matches and the
 * video is added on the client pass.
 */
const subscribe = () => () => {};

function shouldLoadVideo() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return false;
  // navigator.connection is non-standard and absent on Safari; treat missing
  // as "fine to load" rather than blocking everyone.
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }
  ).connection;
  if (connection?.saveData) return false;
  return (
    connection?.effectiveType !== "slow-2g" &&
    connection?.effectiveType !== "2g"
  );
}

/**
 * Campaign video for the product hero. The layout keeps the product
 * photograph prominent until the browser can play the film.
 *
 * Deliberately conservative about when it loads at all:
 *  - `prefers-reduced-motion` — never load, never play.
 *  - Save-Data header or a 2g/slow-2g connection — never load. An autoplaying
 *    loop is not worth someone's data pack.
 *  - The initial page load finishes before the video starts downloading.
 *
 * Muted + playsInline + autoPlay is the only combination browsers will
 * autoplay; the audio track is stripped at encode time anyway.
 */
export default function HeroVideo({
  slug,
  className,
}: {
  slug: string;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [visible, setVisible] = useState(false);
  const allowed = useSyncExternalStore(subscribe, shouldLoadVideo, () => false);
  const afterLoad = useSyncExternalStore(
    subscribeToPageLoad,
    hasPageLoaded,
    () => false,
  );

  if (!allowed || !afterLoad) return null;

  return (
    <video
      ref={videoRef}
      className={className}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden="true"
      tabIndex={-1}
      onPlaying={() => setVisible(true)}
      data-playing={visible || undefined}
    >
      <source src={fragranceFilmUrl(slug)} type="video/mp4" />
      <source src={fragranceFilmUrl(slug, "webm")} type="video/webm" />
    </video>
  );
}
