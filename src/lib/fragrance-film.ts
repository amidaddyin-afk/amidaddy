// Bump this when replacing the published MP4 and WebM files.
const FILM_VERSION = "20261024";

export function fragranceFilmUrl(slug: string, format: "mp4" | "webm" = "mp4") {
  return `/fragrances/${slug}/film.${format}?v=${FILM_VERSION}`;
}

// Bump this when replacing any scroll film or its poster. The version makes the
// address unique, so next.config.ts can let browsers keep the file for a year.
const SCROLL_FILM_VERSION = "20261225";

export const scrollFilmUrl = (basePath: string, name: string) =>
  `${basePath}/${name}?v=${SCROLL_FILM_VERSION}`;

// Hero films are decorative, so the page's still image and other content win
// the first round of downloads.
export function subscribeToPageLoad(onChange: () => void) {
  if (hasPageLoaded()) return () => {};
  window.addEventListener("load", onChange);
  return () => window.removeEventListener("load", onChange);
}

export const hasPageLoaded = () => document.readyState === "complete";
