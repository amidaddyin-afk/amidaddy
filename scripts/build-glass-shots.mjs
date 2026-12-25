/**
 * Renders the store's signature photograph for every product and size: the
 * bottle on a dark ledge, half in the light and half behind reeded glass.
 *
 *   node scripts/build-glass-shots.mjs [--out <dir>] [name ...]
 *
 * - 100ml: the original glass photographs, cropped to 4:5, the generator mark
 *   removed, resampled to 1440x1800.
 * - 20ml and the 20ml set: the real bottles, cut from the studio photograph
 *   assets-source/product-combos/20ml-combo-of-4.jpg, stood in the scene of the
 *   matching 100ml photograph and seen through a computed sheet of reeded
 *   glass (each rib is a cylindrical lens).
 *
 * The originals are not in the repository. Point GLASS_ORIGINALS at the folder
 * that holds 1000314529.png ... 1000314537.png.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";

const ORIGINALS = process.env.GLASS_ORIGINALS ?? "../new pics";
const STUDIO = "assets-source/product-combos/20ml-combo-of-4.jpg";
const W = 1440;
const H = 1800;
const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const OUT = outAt > -1 ? args.splice(outAt, 2)[1] : "public";

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** A plate is lifted a little: its photograph was exposed for a bottle that
 *  filled the frame. */
const LIFT = 1.22;
/** Small repeatable noise, so a rebuild gives the same file. */
let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const raw = async (pipeline) => {
  const { data, info } = await pipeline
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { d: Float32Array.from(data), w: info.width, h: info.height };
};
const original = (n) => sharp(join(ORIGINALS, `10003145${n}.png`));

const grain = (img, amount) => {
  for (let i = 0; i < img.d.length; i += 3) {
    const n = (random() + random() - 1) * amount;
    img.d[i] += n;
    img.d[i + 1] += n;
    img.d[i + 2] += n;
  }
};

const save = async (img, path) => {
  const target = join(OUT, path);
  mkdirSync(dirname(target), { recursive: true });
  await sharp(Buffer.from(Uint8ClampedArray.from(img.d)), {
    raw: { width: img.w, height: img.h, channels: 3 },
  })
    .webp({ quality: 86, smartSubsample: true, effort: 6 })
    .toFile(target);
  console.log(target);
};

/** Paint out the generator's sparkle. The ribs behind it run vertically, so
 *  blending the rows above and below it down each column is exact. */
const removeMark = (img, cx, cy, r) => {
  const top = Math.round(cy - r);
  const bottom = Math.min(img.h - 1, Math.round(cy + r));
  for (let x = Math.round(cx - r); x <= Math.min(img.w - 1, cx + r); x++) {
    const side = smooth(0, 5, r - Math.abs(x - cx));
    for (let y = top; y <= bottom; y++) {
      const t = (y - top) / (bottom - top);
      for (let c = 0; c < 3; c++) {
        let above = 0;
        let below = 0;
        for (let k = 0; k < 4; k++) {
          above += img.d[((top - k) * img.w + x) * 3 + c] / 4;
          below +=
            img.d[(Math.min(img.h - 1, bottom + k) * img.w + x) * 3 + c] / 4;
        }
        const i = (y * img.w + x) * 3 + c;
        img.d[i] += (above * (1 - t) + below * t - img.d[i]) * side;
      }
    }
  }
};

const resample = (img, box, width, height) =>
  raw(
    sharp(Buffer.from(Uint8ClampedArray.from(img.d)), {
      raw: { width: img.w, height: img.h, channels: 3 },
    })
      .extract(box)
      .resize(width, height, { kernel: "lanczos3", fit: "fill" })
      .sharpen({ sigma: 1.5, m1: 0.4, m2: 2.4 }),
  );

/* ---- 100ml: the original photographs ---- */
const LARGE = {
  heavenly: { n: 29, box: [0, 30, 896, 1120], mark: [775, 1075, 34] },
  billionaire: { n: 36, box: [0, 30, 896, 1120], mark: [775, 1075, 34] },
  coldwar: { n: 35, box: [158, 0, 794, 992] },
  "old-love": { n: 31, box: [385, 0, 614, 768] },
};
async function large(slug) {
  const { n, box, mark } = LARGE[slug];
  const img = await raw(original(n));
  if (mark) removeMark(img, ...mark);
  const [left, top, width, height] = box;
  const out = await resample(img, { left, top, width, height }, W, H);
  grain(out, 3);
  await save(out, `fragrances/${slug}/100ml/glass-portrait.webp`);
}

/* ---- 20ml: the real bottles, relit ---- */
/** Outline of each bottle in the studio photograph: [y, left, right]. */
const OUTLINE = {
  "old-love": [
    [706, 236, 464],
    [710, 230, 470],
    [716, 228, 473],
    [1050, 224, 477],
    [1052, 218, 470],
    [1065, 210, 481],
    [1080, 201, 496],
    [1100, 193, 509],
    [1130, 189, 516],
    [1600, 187, 514],
    [1938, 190, 509],
    [1948, 200, 498],
    [1961, 224, 474],
  ],
  heavenly: [
    [708, 631, 855],
    [712, 624, 862],
    [718, 620, 867],
    [1050, 615, 869],
    [1052, 618, 862],
    [1065, 607, 872],
    [1080, 596, 887],
    [1100, 585, 898],
    [1130, 578, 906],
    [1600, 572, 903],
    [1932, 575, 896],
    [1948, 588, 880],
    [1964, 607, 862],
  ],
  billionaire: [
    [704, 1013, 1244],
    [708, 1006, 1250],
    [714, 1004, 1252],
    [1050, 998, 1255],
    [1052, 1000, 1244],
    [1065, 988, 1258],
    [1080, 976, 1274],
    [1100, 966, 1287],
    [1130, 960, 1297],
    [1600, 960, 1300],
    [1700, 968, 1300],
    [1940, 976, 1300],
    [1955, 988, 1288],
    [1970, 1008, 1268],
  ],
  coldwar: [
    [713, 1405, 1636],
    [717, 1398, 1642],
    [723, 1396, 1644],
    [1059, 1390, 1645],
    [1061, 1384, 1640],
    [1070, 1360, 1652],
    [1080, 1351, 1669],
    [1100, 1338, 1686],
    [1130, 1333, 1698],
    [1600, 1330, 1697],
    [1922, 1333, 1696],
    [1940, 1352, 1691],
    [1966, 1402, 1664],
  ],
};
/** How each bottle is graded to sit in its scene. */
const LIGHT = {
  "old-love": {
    gain: 1.08,
    gamma: 1.22,
    white: [1, 0.95, 0.9],
    rim: [255, 92, 70],
    rimPower: 0.5,
    shade: 0.55,
  },
  heavenly: {
    gain: 1.05,
    gamma: 1.05,
    white: [1.02, 1, 0.97],
    rim: [255, 214, 190],
    rimPower: 0.3,
    shade: 0.16,
  },
  billionaire: {
    gain: 1.16,
    gamma: 1.75,
    white: [1.04, 0.97, 0.84],
    rim: [255, 168, 84],
    rimPower: 0.55,
    shade: 0.35,
  },
  coldwar: {
    gain: 1.0,
    gamma: 1.2,
    white: [0.93, 1, 1.03],
    rim: [170, 225, 255],
    rimPower: 0.4,
    shade: 0.42,
  },
};
/** Scene plates: photograph, mirror line just clear of its bottle, and the y
 *  at which that bottle stands. */
const PLATE = {
  heavenly: { n: 30, axis: 536, base: 640 },
  "old-love": { n: 31, axis: 517, base: 654 },
  coldwar: { n: 34, axis: 512, base: 655 },
  billionaire: { n: 33, axis: 535, base: 642 },
};

/** The empty scene: the clear half of the photograph, mirrored about the line
 *  the new bottle (and the glass) will cover. */
async function plate(slug) {
  const { n, axis } = PLATE[slug];
  const photo = await raw(original(n));
  const half = 307;
  const small = {
    d: new Float32Array(half * 2 * photo.h * 3),
    w: half * 2,
    h: photo.h,
  };
  for (let y = 0; y < photo.h; y++)
    for (let x = 0; x < small.w; x++) {
      const from = axis - Math.abs(x - half);
      for (let c = 0; c < 3; c++)
        small.d[(y * small.w + x) * 3 + c] =
          photo.d[(y * photo.w + from) * 3 + c];
    }
  const out = await resample(
    small,
    { left: 0, top: 0, width: small.w, height: small.h },
    W,
    H,
  );
  if (slug !== "heavenly")
    for (let i = 0; i < out.d.length; i++)
      out.d[i] = 255 * (1 - (1 - clamp(out.d[i] / 255)) ** LIFT);
  return out;
}

/** Cut one bottle out at the height wanted, with its alpha. */
async function cutout(slug, height) {
  const rows = OUTLINE[slug];
  const y0 = rows[0][0];
  const y1 = rows.at(-1)[0];
  const x0 = Math.min(...rows.map((r) => r[1])) - 4;
  const x1 = Math.max(...rows.map((r) => r[2])) + 4;
  const scale = height / (y1 - y0);
  const w = Math.round((x1 - x0) * scale);
  const img = await raw(
    sharp(STUDIO)
      .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
      .resize(w, height, { kernel: "lanczos3", fit: "fill" })
      .sharpen({ sigma: 0.8, m1: 0.3, m2: 1.4 }),
  );
  if (slug === "old-love") {
    // The name is printed pale on lit red glass: lift the print off it.
    const soft = await raw(
      sharp(Buffer.from(Uint8ClampedArray.from(img.d)), {
        raw: { width: w, height, channels: 3 },
      }).blur(16),
    );
    for (let y = Math.round((1672 - y0) * scale); y < (1872 - y0) * scale; y++)
      for (let x = Math.round(16 * scale); x < w - 16 * scale; x++) {
        const i = (y * w + x) * 3;
        // Print is the only thing here with green and blue in it.
        const ink =
          (img.d[i + 1] + img.d[i + 2] - soft.d[i + 1] - soft.d[i + 2]) / 2;
        const lift = smooth(5, 26, ink) * 0.72;
        for (let c = 0; c < 3; c++)
          img.d[i + c] += ([244, 214, 214][c] - img.d[i + c]) * lift;
      }
  }
  const edges = [];
  for (let y = 0; y < height; y++) {
    const at = y / scale + y0;
    let k = 0;
    while (k < rows.length - 2 && rows[k + 1][0] < at) k++;
    const t = clamp((at - rows[k][0]) / (rows[k + 1][0] - rows[k][0]));
    edges.push([
      (rows[k][1] + (rows[k + 1][1] - rows[k][1]) * t - x0) * scale + 2.5,
      (rows[k][2] + (rows[k + 1][2] - rows[k][2]) * t - x0) * scale - 2.5,
    ]);
  }
  const { gain, gamma, white, rim, rimPower, shade } = LIGHT[slug];
  const a = new Float32Array(w * height);
  for (let y = 0; y < height; y++) {
    const [l, r] = edges[y];
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      a[i] =
        clamp(x - l + 0.5) *
        clamp(r - x + 0.5) *
        clamp(y + 0.5) *
        clamp(height - y);
      const across = clamp((x - l) / (r - l));
      // Light comes from behind on the left, so the far edges fall away.
      const falloff =
        1 -
        shade *
          (smooth(0.55, 1, across) * 0.6 + smooth(0.16, 0, across) * 0.75) -
        shade * 0.35 * smooth(0.72, 1, y / height);
      const edge = Math.exp(-(((x - l - 5) / 4) ** 2)) * rimPower;
      for (let c = 0; c < 3; c++) {
        const v =
          255 *
          clamp(img.d[i * 3 + c] / 255) ** gamma *
          gain *
          white[c] *
          falloff;
        img.d[i * 3 + c] = 255 - (255 - v) * (1 - (edge * rim[c]) / 255);
      }
    }
  }
  return { ...img, a };
}

/** Stand a bottle on the ledge: contact shadow, reflection, then the bottle. */
function stand(scene, bottle, cx, base, pale) {
  const left = Math.round(cx - bottle.w / 2);
  const top = base - bottle.h;
  const depth = Math.min(H - base, Math.round(bottle.h * 0.24));
  for (let y = base - 26; y < Math.min(H, base + 60); y++)
    for (let x = left - 150; x < left + bottle.w + 150; x++) {
      if (x < 0 || x >= W) continue;
      const dx = (x - cx) / (bottle.w * 0.56);
      const dy = (y - base) / (y < base ? 12 : 26);
      const k = 1 - (pale ? 0.42 : 0.85) * Math.exp(-(dx ** 4) - dy * dy);
      for (let c = 0; c < 3; c++) scene.d[(y * W + x) * 3 + c] *= k;
    }
  for (let j = 1; j < depth; j++) {
    const fade = (pale ? 0.42 : 0.62) * (1 - j / depth) ** 1.3;
    const spread = 1 + j * 0.035;
    for (let x = 0; x < bottle.w; x++) {
      let sum = [0, 0, 0];
      let alpha = 0;
      for (let k = -4; k <= 4; k++) {
        const sx = clamp(Math.round(x + k * spread * 0.5), 0, bottle.w - 1);
        const sy = clamp(
          bottle.h - 1 - Math.round(j + k * spread * 0.4),
          0,
          bottle.h - 1,
        );
        const i = sy * bottle.w + sx;
        alpha += bottle.a[i] / 9;
        for (let c = 0; c < 3; c++)
          sum[c] += (bottle.d[i * 3 + c] * bottle.a[i]) / 9;
      }
      const X = left + x;
      if (X < 0 || X >= W) continue;
      for (let c = 0; c < 3; c++) {
        const i = ((base + j) * W + X) * 3 + c;
        scene.d[i] = scene.d[i] * (1 - fade * alpha) + sum[c] * fade;
      }
    }
  }
  for (let y = 0; y < bottle.h; y++)
    for (let x = 0; x < bottle.w; x++) {
      const X = left + x;
      const Y = top + y;
      if (X < 0 || X >= W || Y < 0 || Y >= H) continue;
      const i = y * bottle.w + x;
      const o = (Y * W + X) * 3;
      for (let c = 0; c < 3; c++)
        scene.d[o + c] += (bottle.d[i * 3 + c] - scene.d[o + c]) * bottle.a[i];
    }
}

const PITCH = 40;

/** Seen through a sheet of reeded glass from x = from to x = to. */
async function reeded(scene, from, to, tint, pale) {
  const src = scene.d.slice();
  // What each rib gathers from the wider scene, for its highlights.
  const glow = await raw(
    sharp(Buffer.from(Uint8ClampedArray.from(src)), {
      raw: { width: W, height: H, channels: 3 },
    }).blur(46),
  );
  const pitch = PITCH;
  const ribs = Array.from({ length: 60 }, () => [random(), random(), random()]);
  for (let x = from; x < to; x++) {
    const n = Math.floor((x - from) / pitch);
    const u = (((x - from) % pitch) / pitch) * 2 - 1;
    const centre = from + (n + 0.5) * pitch;
    const bend = (v) => centre + pitch * 0.5 * (v * 0.8 + 1.35 * v ** 3);
    const [a, b, c0] = ribs[n % ribs.length];
    const seam = Math.exp(-(((1 - Math.abs(u)) / 0.13) ** 2));
    const core = Math.exp(-(((u + 0.42 + a * 0.12) / 0.16) ** 2));
    const dark = Math.exp(-(((u - 0.62) / 0.2) ** 2));
    for (let y = 0; y < H; y++) {
      const v = y / H;
      // Long, uneven streaks of light down each rib.
      const streak =
        0.45 + 0.55 * Math.sin(v * (2.2 + b * 2) * Math.PI + c0 * 6.28) ** 2;
      const lip = Math.exp(-(((x - from - 3) / 2.6) ** 2));
      const behind = Math.exp(-(((x - from - 11) / 5) ** 2));
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -2; k <= 2; k++) {
          const at = clamp(bend(u + k * 0.05), 0, W - 1.001);
          const l = Math.floor(at);
          const t = at - l;
          sum +=
            src[(y * W + l) * 3 + c] * (1 - t) +
            src[(y * W + l + 1) * 3 + c] * t;
        }
        const g = glow.d[(y * W + x) * 3 + c];
        let value =
          (sum / 5) * (pale ? 1 - 0.09 * dark : 0.9 - 0.2 * dark - 0.12 * seam);
        const light =
          (seam * (0.42 + 0.4 * a) + core * (0.2 + 0.5 * b * b)) * streak;
        const lit = clamp((g * (pale ? 1.1 : 2.3) + tint[c] * 0.4) / 255);
        value =
          255 - (255 - value) * (1 - clamp(light * lit * (pale ? 0.9 : 1)));
        value = 255 - (255 - value) * (1 - 0.018 * (1.4 - v));
        value *= 1 - 0.35 * behind;
        const lipLight = lip * (0.5 + 0.4 * Math.sin(v * 5 + 1) ** 2);
        value =
          255 -
          (255 - value) * (1 - (lipLight * (tint[c] * 0.6 + g * 0.6)) / 255);
        scene.d[(y * W + x) * 3 + c] = value;
      }
    }
  }
}

const TINT = {
  "old-love": [255, 214, 190],
  heavenly: [255, 236, 232],
  billionaire: [255, 222, 184],
  coldwar: [200, 232, 250],
};

/** Light behind the glass, where the 100ml photographs carry theirs. */
const LAMP = {
  "old-love": [190, 104, 66],
  billionaire: [214, 132, 58],
  coldwar: [70, 160, 205],
};
function lamp(scene, colour, cx, cy, power) {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k =
        power *
        Math.exp(
          -(((x - cx) / 330) ** 2) - ((y - cy) / (y < cy ? 560 : 90)) ** 2,
        );
      for (let c = 0; c < 3; c++) {
        const i = (y * W + x) * 3 + c;
        scene.d[i] = 255 - (255 - scene.d[i]) * (1 - (k * colour[c]) / 255);
      }
    }
}

async function small(slug) {
  const scene = await plate(slug);
  const bottle = await cutout(slug, 1330);
  const base = Math.round((PLATE[slug].base / 768) * H);
  const pale = slug === "heavenly";
  if (!pale) lamp(scene, LAMP[slug], 1150, 1440, 0.62);
  stand(scene, bottle, W / 2, base, pale);
  await reeded(scene, W / 2 + 18, W, TINT[slug], pale);
  grain(scene, 3.5);
  await save(scene, `fragrances/${slug}/20ml/glass-portrait.webp`);
}

async function smallSet() {
  const cold = await plate("coldwar");
  const warm = await plate("billionaire");
  const scene = { ...cold };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = smooth(0.2, 0.8, x / W);
      for (let c = 0; c < 3; c++) {
        const i = (y * W + x) * 3 + c;
        scene.d[i] = cold.d[i] * (1 - t) * 0.8 + warm.d[i] * t;
      }
    }
  lamp(scene, LAMP.billionaire, 1180, 1400, 0.4);
  const order = ["old-love", "billionaire", "heavenly", "coldwar"];
  const centres = [234, 558, 882, 1206];
  for (const [i, slug] of order.entries())
    stand(scene, await cutout(slug, 1010), centres[i], 1520, false);
  for (const [i, cx] of centres.entries())
    await reeded(
      scene,
      cx + 14,
      i === 3 ? W : cx + 14 + PITCH * 4,
      i < 2 ? TINT.coldwar : TINT.billionaire,
      false,
    );
  grain(scene, 3.5);
  await save(scene, "combos/discovery-4x20ml/glass-portrait.webp");
}

/** The 100ml set is a wide photograph. The panels run straight up and the
 *  ledge falls into shadow, so the frame is extended in both directions. */
async function largeSet() {
  const img = await raw(original(32));
  removeMark(img, 1263, 655, 30);
  const wide = await resample(
    img,
    { left: 110, top: 0, width: 1190, height: 768 },
    W,
    929,
  );
  const out = { d: new Float32Array(W * H * 3), w: W, h: H };
  const top = 590;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < 3; c++) {
        let from = y - top;
        let k = 1;
        if (from < 0) {
          // Slow the top band down rather than repeat it.
          from = Math.min(150, (150 * -from) / top);
          k = 1 - 0.45 * smooth(0, top, top - y);
        } else if (from >= wide.h) {
          const over = from - wide.h;
          from = wide.h - 1;
          k = 1 - 0.9 * smooth(0, 200, over);
        }
        const f = Math.floor(from);
        const t = from - f;
        const n = Math.min(wide.h - 1, f + 1);
        out.d[(y * W + x) * 3 + c] =
          (wide.d[(f * W + x) * 3 + c] * (1 - t) +
            wide.d[(n * W + x) * 3 + c] * t) *
          k;
      }
  grain(out, 3);
  await save(out, "combos/collection-4x100ml/glass-portrait.webp");
}

const jobs = {
  ...Object.fromEntries(
    Object.keys(LARGE).map((s) => [`${s}-100`, () => large(s)]),
  ),
  ...Object.fromEntries(
    Object.keys(PLATE).map((s) => [`${s}-20`, () => small(s)]),
  ),
  "set-20": smallSet,
  "set-100": largeSet,
};
for (const name of args.length ? args : Object.keys(jobs)) await jobs[name]();
