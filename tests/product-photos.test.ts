import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  catalogCardImage,
  productGalleryImages,
  galleryIndices,
  makeFirstPhoto,
  movePhoto,
  withCoverPhoto,
} from "../src/features/catalog/photo-order.ts";
import type { Product } from "../src/lib/data.ts";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const photo = (url: string, variantName: "20ml" | "100ml" | null) => ({
  url,
  alt: url,
  variantName,
});

/**
 * Admin-managed photos share one flat `position` sequence, so the danger is a
 * reorder in one gallery silently shuffling another. Every case below mixes the
 * three galleries and asserts the untouched ones keep their exact order.
 */
const mixed = () => [
  photo("shared-a", null),
  photo("small-a", "20ml"),
  photo("shared-b", null),
  photo("large-a", "100ml"),
  photo("small-b", "20ml"),
  photo("large-b", "100ml"),
];

const urls = (
  photos: ReturnType<typeof mixed>,
  gallery: "20ml" | "100ml" | null,
) => galleryIndices(photos, gallery).map((index) => photos[index].url);

test("a size's own gallery outranks the replaced catalogue cover", () => {
  const product = {
    image: "/default.webp",
    images: ["/shared.webp"],
    variantImages: {
      "20ml": ["/small.webp"],
      "100ml": ["/large.webp"],
    },
  } as Product;
  assert.equal(catalogCardImage(product, "20ml"), "/small.webp");
  assert.equal(catalogCardImage(product, "100ml"), "/large.webp");
  // Replacing the cover must not drag the 100 ml photo onto the 20 ml card.
  product.catalogImage = "/uploaded.webp";
  assert.equal(catalogCardImage(product, "20ml"), "/small.webp");
  assert.equal(catalogCardImage(product, "100ml"), "/large.webp");
  assert.deepEqual(productGalleryImages(product, "20ml"), ["/small.webp"]);
  assert.deepEqual(productGalleryImages(product, "100ml"), ["/large.webp"]);
});

test("a size with no photos of its own falls back to the cover", () => {
  const product = {
    image: "/default.webp",
    images: ["/shared.webp", "/uploaded.webp"],
    catalogImage: "/uploaded.webp",
    variantImages: { "20ml": [], "100ml": [] },
  } as unknown as Product;
  assert.equal(catalogCardImage(product, "20ml"), "/uploaded.webp");
  assert.deepEqual(productGalleryImages(product, "20ml"), [
    "/uploaded.webp",
    "/shared.webp",
  ]);
});

test("each gallery reads only its own photos, in order", () => {
  const photos = mixed();
  assert.deepEqual(urls(photos, null), ["shared-a", "shared-b"]);
  assert.deepEqual(urls(photos, "20ml"), ["small-a", "small-b"]);
  assert.deepEqual(urls(photos, "100ml"), ["large-a", "large-b"]);
});

test("moving a photo leaves the other galleries untouched", () => {
  const next = movePhoto(mixed(), "20ml", 0, 1);
  assert.deepEqual(urls(next, "20ml"), ["small-b", "small-a"]);
  assert.deepEqual(urls(next, null), ["shared-a", "shared-b"]);
  assert.deepEqual(urls(next, "100ml"), ["large-a", "large-b"]);
});

test("a move past either end of a gallery changes nothing", () => {
  const photos = mixed();
  assert.deepEqual(movePhoto(photos, "100ml", 0, -1), photos);
  assert.deepEqual(movePhoto(photos, "100ml", 1, 1), photos);
});

test("promoting a photo makes it the one shoppers see first", () => {
  const next = makeFirstPhoto(mixed(), "100ml", 1);
  assert.deepEqual(urls(next, "100ml"), ["large-b", "large-a"]);
  assert.deepEqual(urls(next, null), ["shared-a", "shared-b"]);
  assert.deepEqual(urls(next, "20ml"), ["small-a", "small-b"]);
});

test("promoting the photo already shown first changes nothing", () => {
  const photos = mixed();
  assert.deepEqual(makeFirstPhoto(photos, "20ml", 0), photos);
});

/**
 * The storefront reads photos through `mapProduct`. If it stopped selecting
 * `variant_name`, or went back to letting the hardcoded catalog override the
 * database, every photo saved in the admin portal would be silently ignored.
 */
test("catalogue queries read the columns the photo editor writes", () => {
  const catalog = read("src/lib/catalog.ts");
  const selects = catalog.match(/product_images\([^)]*\)/g) ?? [];
  assert.ok(selects.length >= 3);
  for (const select of selects) {
    // A wildcard also works against older catalogues without variant_name;
    // mapProduct treats that missing field as a shared photo.
    if (select === "product_images(*)") continue;
    for (const column of ["url", "alt", "position", "variant_name"])
      assert.ok(select.includes(column), `${select} is missing ${column}`);
  }
});

test("saved photos win over the hardcoded catalogue fallback", () => {
  const catalog = read("src/lib/catalog.ts");
  const start = catalog.indexOf("const selected =");
  const end = catalog.indexOf("return [name,", start);
  assert.ok(start > -1 && end > start);
  const selection = catalog.slice(start, end);
  // `explicit` holds the database rows for this size. It must be tested before
  // the fallback, or admin uploads for that size never reach the storefront.
  assert.ok(
    selection.indexOf("explicit") < selection.indexOf("fallbackImages"),
    "the database rows must be preferred over the hardcoded images",
  );
  // No size may fall back to the full product shoot: that list is dominated by
  // 100 ml frames and leaked the wrong bottle into the 20ml gallery.
  assert.ok(
    !selection.includes("productImages"),
    "a size gallery must never fall back to every product photo",
  );
});

/**
 * Photos uploaded through the admin portal are served from Supabase Storage,
 * which is a different host to the rest of the site. next/image refuses any
 * remote host missing from `remotePatterns`, and it fails quietly: the shipped
 * /ref/ photography keeps rendering, so only the admin-managed photos break.
 */
test("next/image allows the Supabase Storage host", () => {
  const config = read("next.config.ts");
  const start = config.indexOf("remotePatterns");
  assert.ok(start > -1, "next.config.ts declares no remotePatterns");
  const patterns = config.slice(start, config.indexOf("]", start));
  assert.match(patterns, /supabase\.co/);
  assert.match(patterns, /storage\/v1\/object\/public/);
});

test("a replaced cover leads its size and keeps the built-in photos", () => {
  const cover = { url: "/new.webp", alt: "Oud", variantName: "20ml" as const };
  // No uploads for 20ml yet: the built-ins are saved behind the new cover.
  assert.deepEqual(
    withCoverPhoto(
      [{ url: "/shared.webp", alt: "Oud", variantName: null }],
      ["/b1.webp", "/b2.webp"],
      cover,
    ).map((photo) => photo.url),
    ["/shared.webp", "/new.webp", "/b1.webp", "/b2.webp"],
  );
  // 20ml already has uploads: the cover goes in front of them, others stay.
  assert.deepEqual(
    withCoverPhoto(
      [
        { url: "/a.webp", alt: "Oud", variantName: "100ml" },
        { url: "/old20.webp", alt: "Oud", variantName: "20ml" },
      ],
      ["/b1.webp"],
      cover,
    ).map((photo) => photo.url),
    ["/a.webp", "/new.webp", "/old20.webp"],
  );
});

/**
 * Every product and size opens with the same kind of photograph: its own
 * bottle, half behind reeded glass. A size that lost its entry would silently
 * go back to whatever was uploaded first.
 */
test("every size leads with its own glass photograph", () => {
  const sizes = [
    ...["old-love", "heavenly", "coldwar", "billionaire"].flatMap((slug) => [
      [slug, "20ml", `/fragrances/${slug}/20ml/`],
      [slug, "100ml", `/fragrances/${slug}/100ml/`],
    ]),
    ["signature-combo-20ml", "20ml", "/combos/discovery-4x20ml/"],
    ["signature-combo-100ml", "100ml", "/combos/collection-4x100ml/"],
  ] as Array<[string, "20ml" | "100ml", string]>;
  for (const [slug, size, folder] of sizes) {
    const uploaded = "https://store.example/uploaded.png";
    const product = {
      slug,
      image: uploaded,
      images: [uploaded],
      variantImages: { [size]: [uploaded, `${folder}glass-wide.webp`] },
    } as unknown as Product;
    const lead = `${folder}glass-portrait.webp`;
    assert.equal(catalogCardImage(product, size), lead);
    const gallery = productGalleryImages(product, size);
    assert.equal(gallery[0], lead);
    // Uploads stay in the gallery, behind the lead.
    assert.ok(gallery.includes(uploaded));
    const file = readFileSync(new URL(`../public${lead}`, import.meta.url));
    assert.ok(file.length < 220 * 1024, `${lead} is too heavy`);
  }
});

test("photos too small for the page are left out of the gallery", () => {
  const product = {
    slug: "coldwar",
    image: "/a.webp",
    images: [],
    variantImages: {
      "100ml": ["/fragrances/coldwar/100ml/glass-wide.webp", "/sharp.webp"],
    },
  } as unknown as Product;
  assert.deepEqual(productGalleryImages(product, "100ml"), [
    "/fragrances/coldwar/100ml/glass-portrait.webp",
    "/sharp.webp",
  ]);
});
