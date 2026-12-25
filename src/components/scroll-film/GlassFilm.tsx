"use client";

import { useEffect, useRef } from "react";

/** Width of one rib in CSS pixels. Matches --rib in glass.css. */
const RIB = 36;
/** How much of the film each rib gathers, in rib widths. Above 1 the ribs
 *  repeat their neighbours, which is what reeded glass does. */
const GATHER = 3.4;
/** Drawn small and scaled up: glass this thick softens what is behind it. */
const CANVAS_WIDTH = 720;

/**
 * The film again, on either side of itself, seen through reeded glass.
 *
 * Each rib is one narrow slice of the current frame squeezed to the width of
 * the rib. It draws only when the film lands on a new frame, so a page at rest
 * costs nothing. The poster stands in until the film is ready and stays when
 * there is no film. Phones show the film edge to edge, so nothing is drawn.
 */
export default function GlassFilm() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const stage = canvas?.closest<HTMLElement>(
      ".scent-film-stage, .scent-chapter-stage",
    );
    const context = canvas?.getContext("2d", { alpha: false });
    if (!canvas || !stage || !context) return;
    const wide = window.matchMedia("(min-width: 901px)");
    let near = false;

    const draw = () => {
      if (!near || !wide.matches) return;
      const video = stage.querySelector("video");
      const poster = stage.querySelector<HTMLImageElement>(
        ".chapter-film-poster",
      );
      const film = video && video.readyState >= 2 ? video : null;
      const source = film ?? (poster?.complete ? poster : null);
      const sourceWidth = film ? film.videoWidth : (poster?.naturalWidth ?? 0);
      const sourceHeight = film
        ? film.videoHeight
        : (poster?.naturalHeight ?? 0);
      if (!source || !sourceWidth) return;

      const scale = CANVAS_WIDTH / stage.clientWidth;
      const height = Math.round(stage.clientHeight * scale);
      if (canvas.width !== CANVAS_WIDTH || canvas.height !== height) {
        canvas.width = CANVAS_WIDTH;
        canvas.height = height;
      }
      const rib = RIB * scale;
      // The frame fills the whole stage, cropped top and bottom.
      const visible = Math.min(
        sourceHeight,
        (sourceWidth * height) / CANVAS_WIDTH,
      );
      const top = (sourceHeight - visible) * 0.42;
      const slice = (rib / CANVAS_WIDTH) * sourceWidth * GATHER;
      const picture = stage.querySelector<HTMLElement>(".scent-film-picture");
      const half = ((picture?.offsetWidth ?? 0) * scale) / 2;
      for (let x = 0; x < CANVAS_WIDTH; x += rib) {
        // The clear film covers the middle.
        if (
          x > CANVAS_WIDTH / 2 - half + rib &&
          x + rib < CANVAS_WIDTH / 2 + half - rib
        )
          continue;
        const centre = ((x + rib / 2) / CANVAS_WIDTH) * sourceWidth;
        const left = Math.max(
          0,
          Math.min(sourceWidth - slice, centre - slice / 2),
        );
        context.drawImage(
          source,
          left,
          top,
          slice,
          visible,
          x,
          0,
          rib + 0.5,
          height,
        );
      }
      canvas.dataset.drawn = "true";
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        draw();
      },
      { rootMargin: "50% 0px" },
    );
    observer.observe(stage);
    // Media and image events do not bubble, but they can be captured here,
    // before the scrubber's own listener asks for the next frame.
    const events = ["seeked", "loadeddata", "load"] as const;
    for (const name of events) stage.addEventListener(name, draw, true);
    window.addEventListener("resize", draw);
    return () => {
      observer.disconnect();
      for (const name of events) stage.removeEventListener(name, draw, true);
      window.removeEventListener("resize", draw);
    };
  }, []);

  return (
    <div className="glass-film" aria-hidden="true">
      <canvas ref={ref} width={CANVAS_WIDTH} height={405} />
    </div>
  );
}
