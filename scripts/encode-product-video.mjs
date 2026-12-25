#!/usr/bin/env node
/**
 * Turn a camera master into a web hero loop.
 *
 * This produces a short, muted, 720x1280 loop at 25fps for the homepage and
 * product heroes. H.264 MP4 is the preferred copy and VP9 WebM is a fallback.
 *
 * Use FFmpeg on PATH, set FFMPEG_PATH to its executable, or install ffmpeg-static.
 *
 * Usage:
 *   node scripts/encode-product-video.mjs <input.mp4> <slug> [startSec] [durationSec]
 *
 * Example:
 *   node scripts/encode-product-video.mjs "productPics/Videos/Old Love.mp4" old-love 10 8
 *
 * Writes public/fragrances/<slug>/film.webm and .mp4. No poster is generated: the hero
 * already renders the product photograph underneath, and the homepage hero fades the
 * loop in over it, so a poster would just be a second decode of the same frame.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";

const [, , input, slug, startArg = "0", durArg = "8"] = process.argv;

if (!input || !slug) {
  console.error(
    "usage: node scripts/encode-product-video.mjs <input> <slug> [start] [duration]",
  );
  process.exit(1);
}

const ffmpeg =
  process.env.FFMPEG_PATH ??
  (await import("ffmpeg-static").catch(() => null))?.default ??
  "ffmpeg";

const start = Number(startArg);
const duration = Number(durArg);
if (
  !Number.isFinite(start) ||
  start < 0 ||
  !Number.isFinite(duration) ||
  duration <= 0
) {
  console.error("start must be nonnegative and duration must be positive");
  process.exit(1);
}

const outBase = `public/fragrances/${slug}/film`;
mkdirSync(dirname(outBase), { recursive: true });

// The source is portrait. Keep the whole frame and spare video decoding and
// download work by scaling it once, dropping unused audio and reducing to 25fps.
const common = [
  "-threads",
  "4",
  "-ss",
  String(start),
  "-i",
  input,
  "-t",
  String(duration),
  "-map",
  "0:v:0",
  "-an",
  "-map_metadata",
  "-1",
  "-filter_threads",
  "2",
  "-vf",
  "fps=25,scale=720:1280:flags=lanczos,setsar=1",
  "-pix_fmt",
  "yuv420p",
  "-g",
  "50",
  "-threads",
  "4",
];

const run = (args, label) => {
  process.stdout.write(`  ${label} ... `);
  execFileSync(ffmpeg, ["-y", "-hide_banner", "-loglevel", "error", ...args], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  console.log("done");
};

const mb = (path) => `${(statSync(path).size / 1048576).toFixed(1)} MB`;

console.log(`\n${slug}: ${input} @ ${start}s for ${duration}s`);

// VP9 fallback. CRF is the quality target; row-mt keeps encoding practical.
run(
  [
    ...common,
    "-c:v",
    "libvpx-vp9",
    "-crf",
    "32",
    "-b:v",
    "0",
    "-row-mt",
    "1",
    "-deadline",
    "good",
    "-cpu-used",
    "3",
    `${outBase}.webm`,
  ],
  "webm",
);

// H.264 for hardware decoding. Cap bitrate peaks and put the index first so
// playback can begin before the whole file arrives.
run(
  [
    ...common,
    "-c:v",
    "libx264",
    "-crf",
    "23",
    "-preset",
    "medium",
    "-profile:v",
    "high",
    "-level:v",
    "3.1",
    "-maxrate",
    "1500k",
    "-bufsize",
    "2250k",
    "-movflags",
    "+faststart",
    `${outBase}.mp4`,
  ],
  "mp4",
);

const originalMb = statSync(input).size / 1048576;
console.log(
  `  webm ${mb(`${outBase}.webm`)} | mp4 ${mb(`${outBase}.mp4`)}` +
    `  (master was ${originalMb.toFixed(1)} MB)`,
);
