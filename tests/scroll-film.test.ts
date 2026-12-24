import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const SLUGS = ["old-love", "heavenly", "coldwar", "billionaire"];

test("every fragrance has its scroll films, posters and ingredient cut-outs", () => {
  for (const slug of SLUGS) {
    const root = `public/fragrances/${slug}`;
    for (const cut of ["story", "chapter"])
      for (const size of ["desktop", "mobile"])
        for (const type of ["mp4", "jpg"]) {
          const file = `${root}/scroll/${cut}-${size}.${type}`;
          assert.ok(existsSync(file), file);
        }
    for (const tier of ["top", "heart", "base"]) {
      const file = `${root}/notes/${tier}-cutout.webp`;
      assert.ok(existsSync(file), file);
    }
  }
});

test("the film can be skipped, and unpins for reduced motion", () => {
  const film = readFileSync("src/components/scroll-film/ScentFilm.tsx", "utf8");
  const page = readFileSync("src/components/ProductDetail.tsx", "utf8");
  const css = readFileSync("src/styles/redesign/scroll-film.css", "utf8");
  assert.match(film, /href="#bottle"/);
  assert.match(page, /id="bottle"/);
  assert.match(film, /data-static=\{reduce \|\| undefined\}/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test("nothing on the page breaks the sticky stage", () => {
  // `overflow-x: hidden` on body makes it a scroll container, and a sticky
  // child then sticks to it instead of the screen: the film scrolls away.
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.match(css, /overflow-x: clip/);
});
