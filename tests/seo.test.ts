import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

import { BUYING_GUIDES } from "../src/lib/buying-guides.ts";
import { PRODUCTS } from "../src/lib/data.ts";
import { LESSONS_WITH_NUMBERS } from "../src/lib/scent-school.ts";

test("guides only link to products and lessons that exist", () => {
  const products = new Set(PRODUCTS.map(({ slug }) => slug));
  const lessons = new Set(LESSONS_WITH_NUMBERS.map(({ slug }) => slug));
  for (const guide of BUYING_GUIDES) {
    assert.ok(lessons.has(guide.lesson.slug), guide.lesson.slug);
    for (const pick of guide.picks) {
      assert.ok(products.has(pick.slug), pick.slug);
    }
  }
});

test("guide titles, descriptions and headings are unique and fit a result", () => {
  for (const key of ["slug", "title", "description", "heading"] as const) {
    const values = BUYING_GUIDES.map((guide) => guide[key]);
    assert.equal(new Set(values).size, values.length, key);
  }
  for (const { title, description } of BUYING_GUIDES) {
    assert.ok(title.length <= 60, title);
    assert.ok(description.length <= 160, description);
  }
});

test("the sitemap lists the guides and our approach", () => {
  const sitemap = readFileSync("src/app/sitemap.ts", "utf8");
  assert.match(sitemap, /BUYING_GUIDES/);
  assert.match(sitemap, /"\/our-approach"/);
});
