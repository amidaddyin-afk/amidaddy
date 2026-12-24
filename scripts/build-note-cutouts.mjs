#!/usr/bin/env node
/**
 * Lifts the ingredients off the dark studio ground of each note photograph, so
 * they can float around the scroll film instead of sitting in a rectangle.
 *
 * The ground is a dark burgundy glow and the subjects are bright, so opacity
 * starts from the light in each pixel, which keeps splashes and droplets
 * glassy. On its own that punches holes in dark leaves and vanilla pods, so
 * densely lit areas are made solid and any hole left inside them is closed.
 *
 * Usage: node scripts/build-note-cutouts.mjs
 */
import sharp from "sharp";

const SLUGS = ["old-love", "heavenly", "coldwar", "billionaire"];
const SIZE = 1100;
/** Half the widest dark gap to bridge, in half-size pixels. */
const GAP = 7;
/** Holes up to this share of the frame are closed. Bigger ones are splashes. */
const HOLE = 0.012;

/**
 * Props that are not the subject, as ellipses [x, y, rx, ry] in shares of the
 * frame; ingredients too dark to find by
 * light, drawn by hand as SVG shapes over the same 0..1 frame; and frames whose studio halo is
 * bright enough to be mistaken for an ingredient.
 */
const FIXES = {
  "heavenly/top": { halo: true },
  "heavenly/base": { drop: [[0.04, 0.98, 0.27, 0.25]] },
  "coldwar/top": { solid: '<ellipse cx=".415" cy=".41" rx=".095" ry=".11"/>' },
  "coldwar/heart": {
    solid: '<ellipse cx=".51" cy=".425" rx=".115" ry=".135"/>',
  },
  "billionaire/heart": {
    solid:
      '<path d="M.696.365.862.365.832.52.74.665.66.715.58.855.49.98.44.94.405.835.27.88.43.73.6.49Z"/>',
  },
  "old-love/base": {
    drop: [
      [0.06, 0.97, 0.24, 0.17],
      [0.94, 0.98, 0.2, 0.15],
    ],
  },
};

const ramp = (value, from, to) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Separable min or max over a square window. */
function spread(source, width, height, radius, pick) {
  const pass = (input, length, lines, step, lineStep) => {
    const output = new Float32Array(input.length);
    for (let line = 0; line < lines; line++) {
      for (let i = 0; i < length; i++) {
        let best = input[line * lineStep + i * step];
        const last = Math.min(length - 1, i + radius);
        for (let j = Math.max(0, i - radius); j <= last; j++)
          best = pick(best, input[line * lineStep + j * step]);
        output[line * lineStep + i * step] = best;
      }
    }
    return output;
  };
  return pass(pass(source, width, height, 1, width), height, width, width, 1);
}

/** Closes every hole in `alpha` smaller than `limit` pixels, in place. */
function closeHoles(alpha, width, height, limit) {
  const seen = new Uint8Array(alpha.length);
  for (let start = 0; start < alpha.length; start++) {
    if (seen[start] || alpha[start] > 0.6) continue;
    const region = [start];
    seen[start] = 1;
    for (let k = 0; k < region.length; k++) {
      const i = region[k];
      const x = i % width;
      for (const j of [
        x > 0 ? i - 1 : -1,
        x < width - 1 ? i + 1 : -1,
        i - width,
        i + width,
      ]) {
        if (j < 0 || j >= alpha.length || seen[j] || alpha[j] > 0.6) continue;
        seen[j] = 1;
        region.push(j);
      }
    }
    if (region.length < limit) for (const i of region) alpha[i] = 1;
  }
}

async function cutout(slug, tier) {
  const fix = FIXES[`${slug}/${tier}`] ?? {};
  // The published photo, not the master in assets-source: some notes were
  // re-shot after the masters were filed (Billionaire no longer shows whisky).
  const { data, info } = await sharp(
    `public/fragrances/${slug}/notes/${tier}.webp`,
  )
    .resize(SIZE, SIZE, { fit: "inside" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const count = width * height;

  // Green is nearly absent from the burgundy ground, so it separates best; the
  // red term keeps saturated reds such as strawberry and chilli.
  let light = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    light[i] = Math.max(g * 1.25, r - 78, b - 60);
  }
  if (fix.halo) {
    // A halo is smooth, so its darkest neighbour is nearly as bright as it is.
    // Taking that away leaves only what stands out from it.
    const floor = spread(light, width, height, 12, Math.min);
    light = light.map((v, i) =>
      Math.max(v - floor[i] * 0.95, ramp(v, 185, 225) * 255),
    );
  }

  const solid = Buffer.alloc(count);
  const inside = (x, y, [cx, cy, rx, ry]) =>
    Math.hypot((x / width - cx) / rx, (y / height - cy) / ry);
  for (let i = 0; i < count; i++)
    solid[i] = Math.round(255 * ramp(light[i], 44, 96));
  // Bridge the dark gaps inside an ingredient. Done at half size, where it is
  // eight times quicker, then blurred so the bridges have no corners.
  const [w2, h2] = [Math.round(width / 2), Math.round(height / 2)];
  const small = await sharp(solid, { raw: { width, height, channels: 1 } })
    .resize(w2, h2, { fit: "fill" })
    .extractChannel(0)
    .raw()
    .toBuffer();
  const grown = spread(Float32Array.from(small), w2, h2, GAP, Math.max);
  const bridged = spread(grown, w2, h2, GAP + 1, Math.min);
  const density = await sharp(Buffer.from(Uint8Array.from(bridged)), {
    raw: { width: w2, height: h2, channels: 1 },
  })
    .resize(width, height, { fit: "fill" })
    .blur(6)
    .extractChannel(0)
    .raw()
    .toBuffer();
  const drawn = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1 1" preserveAspectRatio="none"><path fill="#000" d="M0 0H1V1H0Z"/><g fill="#fff">${fix.solid ?? ""}</g></svg>`,
    ),
  )
    .blur(2)
    .extractChannel(0)
    .raw()
    .toBuffer();
  const body = new Float32Array(count);
  for (let i = 0; i < count; i++)
    body[i] = Math.max(
      ramp(light[i], 26, 92),
      ramp(density[i], 110, 190),
      drawn[i] / 255,
    );
  closeHoles(body, width, height, count * HOLE);

  const alpha = Buffer.alloc(count);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      // Fade the frame's own edges, or a splash that runs out of shot would
      // end in a straight line.
      let keep =
        ramp(Math.min(x, width - 1 - x), 0, width * 0.14) *
        ramp(Math.min(y, height - 1 - y), 0, height * 0.12);
      for (const area of fix.drop ?? [])
        keep *= ramp(inside(x, y, area), 0.85, 1.05);
      alpha[i] = Math.round(255 * body[i] * keep);
    }
  }
  // Takes the staircase off the filled edges.
  const edge = await sharp(alpha, { raw: { width, height, channels: 1 } })
    .blur(0.8)
    .extractChannel(0)
    .raw()
    .toBuffer();

  const file = `public/fragrances/${slug}/notes/${tier}-cutout.webp`;
  const { size } = await sharp(data, { raw: { width, height, channels: 3 } })
    .joinChannel(edge, { raw: { width, height, channels: 1 } })
    .webp({ quality: 82, alphaQuality: 85 })
    .toFile(file);
  console.log(`${file}  ${width}x${height}  ${(size / 1024).toFixed(0)} KB`);
}

await Promise.all(
  SLUGS.flatMap((slug) =>
    ["top", "heart", "base"].map((tier) => cutout(slug, tier)),
  ),
);
