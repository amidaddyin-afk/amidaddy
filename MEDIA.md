# Photos and videos: where everything lives

Every image and video the site shows is in `public/`, grouped by what it shows:

- `public/fragrances/<fragrance>/`: one folder per fragrance (`old-love`, `billionaire`, `heavenly`, `coldwar`), split by size.
- `public/combos/`: the two four-bottle sets.
- `public/site/`: photos that belong to one page or section.

## How to replace a photo

1. Find the photo in the tables below.
2. Save your new photo **over the old file, with exactly the same name and format** (`.webp`, `.mp4`, and so on).
3. Commit and deploy. The site picks it up; no code changes are needed.

Tips:

- **Format.** Export as `.webp` at 2400 px on the longest side or smaller. [Squoosh](https://squoosh.app) converts a JPG or PNG to WebP in the browser.
- **Match the shape.** Portrait slots need portrait photos, wide slots need wide ones, or the photo gets cropped.
- **`.avif` twins.** The Our Approach hero has a `.webp` and an `.avif`. Replace both so browsers see the same photo.
- **Blur placeholder.** While a photo loads, a tiny blurred preview of the _old_ photo flashes briefly. Run `node scripts/optimize-images.mjs` to refresh it (optional).
- **Old version still showing after deploy?** That is the image cache. Give the file a new name and update the path in the code, or ask a developer.

Product galleries can also be changed **without touching files**. In Admin, open a fragrance and choose **Photos**. Anything uploaded there overrides the built-in photos below for that gallery, and each photo shows its file path.

## Fragrances: `public/fragrances/<fragrance>/`

| File                                                        | What it is                                               | Where it shows                                                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `100ml/glass-portrait.webp`, `20ml/glass-portrait.webp`     | The signature photo: half the bottle behind reeded glass | The first photo of that size everywhere: cards, product page, bag, quiz, combo builder. Set in `src/features/catalog/photo-order.ts`   |
| `100ml/bottle.webp`                                         | The 100 ml bottle                                        | 100 ml product gallery, product cards at 100 ml, homepage size showcase, 4 × 100 ml collection gallery                                 |
| `100ml/bottle-wide.webp`                                    | Wide 100 ml shot (Billionaire, Heavenly)                 | 100 ml product gallery. Billionaire's is also the Shop page "100ml fragrances" band                                                    |
| `20ml/studio.webp`                                          | The 20 ml studio shot                                    | 20 ml product gallery, product cards at 20 ml, homepage size showcase, Scent Finder                                                    |
| `20ml/bottle.webp`                                          | The 20 ml bottle                                         | 20 ml product gallery, discovery set gallery                                                                                           |
| `20ml/bottle-tall.webp`, `20ml/bottle-wide.webp`            | Extra 20 ml shots (Heavenly, Billionaire)                | 20 ml product gallery.                                                                                                                 |
| `20ml/catalog.webp`                                         | Older 20 ml catalogue shot                               | Only if the database still points at it                                                                                                |
| `campaign/<number>.webp`                                    | Model shoot, named by the photographer's frame number    | Product page gallery (all sizes). Admin Photos lists the ones in use                                                                   |
| `notes/top.webp`, `heart.webp`, `base.webp`                 | Note ingredients                                         | Combo pages, and the source for the cut-outs below                                                                                     |
| `notes/*-cutout.webp`                                       | The same ingredients on a transparent ground             | Floating beside the scroll film on the fragrance page. Rebuild with `node scripts/build-note-cutouts.mjs` after replacing a note photo |
| `scroll/story-desktop / -mobile` (`.mp4` + `.jpg` poster)   | The film a visitor plays by scrolling                    | Fragrance page, under the hero. Re-encode with `node scripts/encode-scroll-films.mjs <masters folder>`                                 |
| `scroll/chapter-desktop / -mobile` (`.mp4` + `.jpg` poster) | A shorter cut of the same film                           | Homepage fragrance chapters                                                                                                            |
| `film.mp4` + `film.webm`                                    | The fragrance film                                       | Product page hero and homepage hero slideshow. Re-encode with `node scripts/encode-product-video.mjs`, which writes both files         |
| `heavenly/both-sizes-wide.webp`                             | Heavenly in 100 ml and 20 ml side by side                | Heavenly gallery, Shop page "20ml fragrances" band                                                                                     |

The homepage and individual fragrance pages use the same hero clips. After replacing the MP4 and WebM encodes, bump `FILM_VERSION` in `src/lib/fragrance-film.ts` so visitors fetch the updated files.

## Combos: `public/combos/`

| File                                | Where it shows                                                                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `*/glass-portrait.webp`             | The signature photo of each set. First photo everywhere; the 20 ml one also closes the homepage and stands beside the sign-in form |
| `discovery-4x20ml/pack.webp`        | Discovery set (4 × 20 ml): product photo                                                                                           |
| `discovery-4x20ml/gallery-*.webp`   | Discovery set gallery, only if the database points at them                                                                         |
| `collection-4x100ml/pack.webp`      | Collection (4 × 100 ml): product photo, Shop page "pack of 4" band                                                                 |
| `collection-4x100ml/pack-wide.webp` | Collection gallery (kept out of galleries: too soft)                                                                               |
| `collection-4x100ml/gallery-*.webp` | Collection gallery, only if the database points at them                                                                            |

## Site sections: `public/site/`

The homepage has its **own copies** of its editorial photos, so replacing one changes only the homepage, not the product pages.

| Folder / file                                                            | Where it shows                                                                            |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `home/hero-poster.webp`                                                  | Homepage hero, behind the film (and instead of it on slow connections)                    |
| `home/story-<fragrance>.webp` + `-mobile.webp`                           | Not shown any more: the scroll films replaced these homepage bands                        |
| `home/composition.webp` + `-mobile.webp`                                 | Homepage "Every detail, considered."                                                      |
| `home/closing.webp` + `-mobile.webp`                                     | No longer used: too soft for a full-width band                                            |
| `shop/hero-glass-1360.webp` and `shop/hero-glass-720.webp`               | Shop hero, with two widths of the same four-bottle photograph                             |
| `our-approach/*` (`.webp` + `.avif`)                                     | Our Approach page: `hero`, `macro`, `sizes`, `discovery-set`, `20ml-<fragrance>`          |
| `scent-school/*.webp`                                                    | Scent School lesson photos                                                                |
| `scent-school/film/<chapter>-desktop / -mobile` (`.mp4` + `.jpg` poster) | Scent School scroll films. Re-encode with `node scripts/encode-scent-school.mjs`          |
| `account/sign-in.webp`                                                   | Sign-in, sign-up and verify-email pages                                                   |
| `not-found/photo.webp`                                                   | The 404 page                                                                              |
| `brand/*`                                                                | Monogram and signature mark in the header; `amidaddy-icon-64.png` is the browser-tab icon |
| `certifications/*.png`                                                   | Certification badges. Rebuilt by `node scripts/build-certification-badges.mjs`            |
| `preview-cinematic/*`                                                    | Internal `/preview/cinematic` design page only                                            |

The default link preview uses `public/site/brand/amidaddy-glass-collection-share.jpg`. To refresh it, export a 1200 × 630 JPEG with a new filename and update `collectionShareImage` in `src/app/layout.tsx`. Sharing apps may cache the old preview until they fetch the page again.

`public/llms.txt` stays at the top level.

## Not on the site

`assets-source/archive-public/` holds files that used to be in `public/` but nothing referenced. They keep their old paths, are not deployed, and can be deleted. Camera originals are in the rest of `assets-source/`.

## Signature glass photos

`scripts/build-glass-shots.mjs` renders all ten at 1440 × 1800, under 200 KB each. The 100 ml ones come from the original glass photographs (kept outside the repository; set `GLASS_ORIGINALS`). The 20 ml ones use the real bottles in `assets-source/product-combos/20ml-combo-of-4.jpg`.
