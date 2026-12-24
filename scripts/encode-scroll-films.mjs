#!/usr/bin/env node
/**
 * Cuts the scroll films: the clips a visitor plays by scrolling.
 *
 *   story    five beats for the product page (opening, top, heart, base, bottle)
 *   chapter  two beats for the homepage, short because all four sit on one page
 *
 * Every beat is one uninterrupted shot from the campaign master, slowed so the
 * picture moves gently under the scroll, and joined to the next with a
 * crossfade. A hard cut under a scrollbar reads as a glitch; a dissolve the
 * visitor controls reads as film. Beats avoid the parts of the masters that
 * have the large logo burned across the middle.
 *
 * `-g 5` puts a keyframe every five frames so seeking costs the same anywhere
 * in the clip; see scripts/encode-scent-school.mjs for the measurements.
 *
 * The masters are large ProRes files that live outside the repo.
 * FFmpeg: set FFMPEG_PATH, or install ffmpeg-static, or have it on PATH.
 *
 * Usage:
 *   node scripts/encode-scroll-films.mjs <masters folder> [slug]
 */
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const [, , mastersDir, onlySlug] = process.argv;
if (!mastersDir) {
  console.error(
    "usage: node scripts/encode-scroll-films.mjs <masters folder> [slug]",
  );
  process.exit(1);
}

const ffmpeg =
  process.env.FFMPEG_PATH ??
  (await import("ffmpeg-static").catch(() => null))?.default ??
  "ffmpeg";

/** Seconds each beat lasts in the finished clip, before crossfades overlap. */
const BEAT = 2.8;
const FADE = 0.4;
const FPS = 25;

/**
 * [start, end] in master seconds. Masters are 50fps unless `sourceFps` says so.
 * A beat may list two shots; they share it.
 * `match` finds the master by name. `chapter` picks two story beats by index.
 */
const FILMS = {
  "old-love": {
    match: /old love/i,
    beats: [
      [[17.24, 18.3]],
      [[5.8, 6.95]],
      [[10.84, 11.98]],
      [[14.72, 17.08]],
      [[25.98, 26.52]],
    ],
    chapter: [2, 4],
  },
  heavenly: {
    match: /heavenly/i,
    beats: [
      [[10.28, 12.04]],
      [[9.02, 10.14]],
      [[18.5, 19.94]],
      [[22.54, 24.38]],
      [[25.76, 27.3]],
    ],
    chapter: [1, 4],
  },
  coldwar: {
    match: /cold\s*war/i,
    beats: [
      [[10.18, 12.02]],
      [[13.98, 15.3]],
      [[6.82, 8.58]],
      [
        [8.7, 9.38],
        [9.5, 10.06],
      ],
      [[15.42, 16.2]],
    ],
    chapter: [0, 4],
  },
  billionaire: {
    match: /billionaire/i,
    sourceFps: 25,
    beats: [
      [[20.9, 21.66]],
      [[2.62, 4.7]],
      [[16.5, 17.5]],
      [[17.62, 18.62]],
      [[21.8, 22.3]],
    ],
    chapter: [0, 4],
  },
};

const VARIANTS = [
  { name: "desktop", size: "1080:1920", crf: 27 },
  { name: "mobile", size: "720:1280", crf: 27 },
];

const quiet = ["-y", "-hide_banner", "-loglevel", "error"];
const outputs = (crf) => [
  ...["-an", "-map_metadata", "-1", "-c:v", "libx264"],
  // xfade may hand over 4:4:4, which phones cannot decode.
  ...["-pix_fmt", "yuv420p", "-profile:v", "main"],
  ...["-crf", String(crf), "-threads", "2"],
];

/** Renders one shot, slowed to `out` seconds, as a near-lossless piece. */
async function renderShot(master, { start, end, out }, sourceFps, file) {
  const stretch = out / (end - start);
  // A 50fps master has a real frame for every step up to half speed. Past that
  // the missing ones are interpolated, or the shot steps instead of gliding.
  const rate =
    stretch * FPS > sourceFps * 1.1
      ? `minterpolate=fps=${FPS}:mi_mode=mci:mc_mode=aobmc:vsbmc=1:scd=none`
      : `fps=${FPS}`;
  await run(ffmpeg, [
    ...quiet,
    ...["-ss", String(start), "-t", String(end - start), "-i", master],
    "-vf",
    `scale=1080:1920:flags=lanczos,setsar=1,setpts=(PTS-STARTPTS)*${stretch.toFixed(5)},` +
      `${rate},tpad=stop_mode=clone:stop_duration=1,trim=duration=${out.toFixed(3)}`,
    ...outputs(12),
    ...["-preset", "veryfast", file],
  ]);
}

/** Dissolves the rendered shots together at one delivery size. */
async function assemble(shots, base, variant) {
  const mp4 = `${base}-${variant.name}.mp4`;
  const parts = shots.map(
    (_, i) =>
      `[${i}:v]scale=${variant.size}:flags=lanczos,settb=1/${FPS},format=yuv420p[s${i}]`,
  );
  let last = "s0";
  let length = shots[0].out;
  for (let i = 1; i < shots.length; i++) {
    parts.push(
      `[${last}][s${i}]xfade=transition=fade:duration=${FADE}:offset=${(length - FADE).toFixed(3)}[x${i}]`,
    );
    last = `x${i}`;
    length += shots[i].out - FADE;
  }
  await run(ffmpeg, [
    ...quiet,
    ...shots.flatMap(({ file }) => ["-i", file]),
    ...["-filter_complex", parts.join(";"), "-map", `[${last}]`],
    ...outputs(variant.crf),
    ...["-preset", "slow", "-g", "5", "-keyint_min", "5"],
    ...["-sc_threshold", "0", "-movflags", "+faststart", mp4],
  ]);
  await run(ffmpeg, [
    ...quiet,
    ...["-i", mp4, "-frames:v", "1", "-q:v", "3"],
    `${base}-${variant.name}.jpg`,
  ]);
  console.log(`${mp4}  ${(statSync(mp4).size / 1048576).toFixed(2)} MB`);
}

/** Runs jobs four at a time: uses the machine without starving it. */
async function pool(jobs) {
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (jobs.length) await jobs.shift()();
    }),
  );
}

const work = mkdtempSync(join(tmpdir(), "scroll-films-"));
const masters = readdirSync(mastersDir);
const renders = [];
const assemblies = [];
for (const [slug, film] of Object.entries(FILMS)) {
  if (onlySlug && slug !== onlySlug) continue;
  const name = masters.find((entry) => film.match.test(entry));
  if (!name) {
    console.error(`No master for ${slug} in ${mastersDir}`);
    process.exitCode = 1;
    continue;
  }
  const out = `public/fragrances/${slug}/scroll`;
  mkdirSync(out, { recursive: true });
  const beats = film.beats.map((beat, b) =>
    beat.map(([start, end], i) => ({
      start,
      end,
      out: (BEAT + FADE * (beat.length - 1)) / beat.length,
      file: join(work, `${slug}-${b}-${i}.mp4`),
    })),
  );
  for (const shot of beats.flat())
    renders.push(() =>
      renderShot(join(mastersDir, name), shot, film.sourceFps ?? 50, shot.file),
    );
  const cuts = {
    story: beats.flat(),
    chapter: film.chapter.flatMap((index) => beats[index]),
  };
  for (const [cut, shots] of Object.entries(cuts))
    for (const variant of VARIANTS)
      assemblies.push(() => assemble(shots, join(out, cut), variant));
}

try {
  await pool(renders);
  await pool(assemblies);
} finally {
  rmSync(work, { recursive: true, force: true });
}
