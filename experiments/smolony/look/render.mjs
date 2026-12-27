// A small renderer: turns solid shapes into lit pictures. It started as the renderer of the
// first Smolony art (commit 02a52fc) and works in the same way: a ray for each part of a pixel
// walks towards the shapes until it touches one.
//
// X points right, y towards the viewer and z up. One unit is one unit of the game's world.
// The camera looks down at 42 degrees and has no perspective, so a ball looks round:
// a point shows at x, y * DOWN - z * UP.

export const DOWN = Math.sin((42 * Math.PI) / 180);
export const UP = Math.cos((42 * Math.PI) / 180);
// The sun stands on the left, a little towards the viewer, for every picture.
export const SUN = unit([-0.66, 0.3, 0.82]);
const SUNLIGHT = [1.62, 1.42, 1.08], SKY = [0.40, 0.50, 0.68], GROUND = [0.20, 0.19, 0.08];
const SHADE = [0.022, 0.03, 0.05]; // the color of shadows on the ground

export function unit([x, y, z]) {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

export function hash(x, y = 0, z = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise from 0 to 1.
export function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const plane = (k) => {
    const a = hash(X, Y, k), b = hash(X + 1, Y, k), c = hash(X, Y + 1, k), d = hash(X + 1, Y + 1, k);
    const p = a + (b - a) * u, q = c + (d - c) * u;
    return p + (q - p) * v;
  };
  const a = plane(Z);
  return w === 0 ? a : a + (plane(Z + 1) - a) * w;
}

// ---- Shapes. `at` is the center, `turn` angles around z, y and x, `m` a material from
// materials.mjs. `lump` makes the surface rough, `round` its edges, and `melt` lets
// neighbours in a list flow into each other, for bodies.

const rotation = ([a = 0, b = 0, c = 0]) => {
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [ca * cb, ca * sb * sc - sa * cc, ca * sb * cc + sa * sc, sa * cb, sa * sb * sc + ca * cc, sa * sb * cc - ca * sc, -sb, cb * sc, cb * cc];
};
const times = (a, b) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
const shape = (kind, at, size, m, o = {}, reach) =>
  ({ kind, at, size, m, r: rotation(o.turn ?? []), scale: 1, lump: o.lump ?? 0, round: o.round ?? 0, melt: o.melt ?? 0, wave: o.wave, shell: o.shell, reach: reach + (o.lump ?? 0) + (o.round ?? 0) + (m.deep ?? 0) + (o.wave ? o.wave.high : 0) });
export const ball = (at, size, m, o) => shape(0, at, typeof size === "number" ? [size, size, size] : size, m, o, typeof size === "number" ? size : Math.max(...size));
export const box = (at, size, m, o) => shape(1, at, size, m, o, Math.hypot(...size));
export const cone = (at, [bottom, top, half], m, o) => shape(3, at, [bottom, top, half], m, o, Math.hypot(Math.max(bottom, top), half));
// Roofs stand on `at`: half length, half width, height. A gable's ridge runs along x.
export const gable = (at, size, m, o) => shape(4, at, size, m, o, Math.hypot(...size));
export const spire = (at, size, m, o) => shape(5, at, size, m, o, Math.hypot(...size));
// Cloth in the wind: half length, half thickness, half height. It hangs from its left edge.
export const sheet = (at, size, m, o) => shape(6, at, size, m, o, Math.hypot(...size));
// A stick from one point to another. Its own z runs along it.
export function rod(from, to, r1, r2, m, { lump = 0, melt = 0 } = {}) {
  const axis = to.map((v, i) => v - from[i]), length = Math.hypot(...axis) || 1e-6, z = axis.map((v) => v / length);
  const x = unit(Math.abs(z[2]) > 0.9 ? [1, 0, -z[0] / z[2]] : [-z[1], z[0], 0]);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const r = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  return { kind: 2, at: from.map((v, i) => v + axis[i] / 2), size: [r1, r2, length / 2], m, r, scale: 1, lump, round: 0, melt, reach: length / 2 + Math.max(r1, r2) + lump + (m.deep ?? 0) };
}

// Moves, turns and scales a list of shapes. `turn` is an angle around z, or [z, y, x].
export function placed(shapes, [x, y, z = 0], turn = 0, scale = 1) {
  const q = rotation(Array.isArray(turn) ? turn : [turn]);
  return shapes.map((o) => {
    const [a, b, c] = o.at.map((v) => v * scale);
    return {
      ...o,
      at: [q[0] * a + q[1] * b + q[2] * c + x, q[3] * a + q[4] * b + q[5] * c + y, q[6] * a + q[7] * b + q[8] * c + z],
      r: times(q, o.r), scale: o.scale * scale,
    };
  });
}

// ---- Distances

// Damage: `hits` are [x, y, z, r] in the space of the shapes. Each takes a ragged bite out of what
// it touches and burns what is around it.
export function damaged(shapes, hits) {
  return shapes.map((o) => {
    const near = hits.map(([x, y, z, r]) => {
      const d = [x - o.at[0], y - o.at[1], z - o.at[2]].map((v) => v / o.scale), q = o.r;
      return [q[0] * d[0] + q[3] * d[1] + q[6] * d[2], q[1] * d[0] + q[4] * d[1] + q[7] * d[2], q[2] * d[0] + q[5] * d[1] + q[8] * d[2], r / o.scale];
    }).filter(([x, y, z, r]) => Math.hypot(x, y, z) < o.reach + r * 3);
    return near.length ? { ...o, hits: near } : o;
  });
}
// How deep a point is in the bites (above 0 is gone), and how burnt it is from 0 to 1.
function bite(o) {
  let deep = -1e9;
  const [x, y, z] = local;
  for (const [a, b, c, r] of o.hits) {
    const far = Math.hypot(x - a, y - b, z - c);
    if (far < r * 1.6 + 2) deep = Math.max(deep, r - far + (noise(x * 0.8, y * 0.8, z * 0.8) - 0.5) * r * 0.7);
    else deep = Math.max(deep, (r - far) * 0.6);
  }
  return deep;
}
function burnt(o) {
  let most = 0;
  const [x, y, z] = local;
  for (const [a, b, c, r] of o.hits) most = Math.max(most, 1.15 - (Math.hypot(x - a, y - b, (z - c) * (z > c ? 0.6 : 1)) - r) / (r * 1.1) + 0.7 * (noise(x * 0.5, y * 0.5, z * 0.35) - 0.5));
  return Math.min(1, Math.max(0, most));
}

const local = [0, 0, 0];
function toLocal(o, x, y, z) {
  const r = o.r, k = 1 / o.scale;
  x = (x - o.at[0]) * k; y = (y - o.at[1]) * k; z = (z - o.at[2]) * k;
  local[0] = r[0] * x + r[3] * y + r[6] * z;
  local[1] = r[1] * x + r[4] * y + r[7] * z;
  local[2] = r[2] * x + r[5] * y + r[8] * z;
}

function distance(o, x, y, z) {
  toLocal(o, x, y, z);
  const a = o.size[0], b = o.size[1], c = o.size[2];
  const X = Math.abs(local[0]), Z = local[2];
  let Y = Math.abs(local[1]), d;
  switch (o.kind) {
    case 0: {
      const p = X / a, q = Y / b, s = Z / c, k = Math.sqrt(p * p + q * q + s * s);
      const g = Math.sqrt((p / a) ** 2 + (q / b) ** 2 + (s / c) ** 2);
      d = g < 1e-9 ? -Math.min(a, b, c) : (k * (k - 1)) / g;
      break;
    }
    case 6: {
      const { high, long, phase } = o.wave, t = (local[0] + a) / (2 * a);
      Y = Math.abs(local[1] - high * Math.min(1, Math.max(0, t) * 1.6) * Math.sin((local[0] / long) * 6.2832 - phase + Z * 0.12));
      const p = X - a, q = Y - b, s = Math.abs(Z + 0.12 * c * t * t) - c;
      d = 0.75 * (Math.sqrt(Math.max(p, 0) ** 2 + Math.max(q, 0) ** 2 + Math.max(s, 0) ** 2) + Math.min(Math.max(p, q, s), 0));
      break;
    }
    case 1: {
      const p = X - a, q = Y - b, s = Math.abs(Z) - c;
      d = Math.sqrt(Math.max(p, 0) ** 2 + Math.max(q, 0) ** 2 + Math.max(s, 0) ** 2) + Math.min(Math.max(p, q, s), 0);
      break;
    }
    case 2: {
      const t = Math.max(-c, Math.min(c, Z));
      d = Math.sqrt(X * X + Y * Y + (Z - t) ** 2) - a - ((b - a) * (t + c)) / (2 * c);
      break;
    }
    case 3: {
      const t = Math.max(0, Math.min(1, (Z + c) / (2 * c))), slope = (a - b) / (2 * c);
      d = Math.max((Math.sqrt(X * X + Y * Y) - a - (b - a) * t) / Math.sqrt(1 + slope * slope), Math.abs(Z) - c);
      break;
    }
    case 4: {
      const slope = (Y * c + Z * b - b * c) / Math.sqrt(b * b + c * c);
      d = Math.max(X - a, slope, -Z);
      if (o.shell) d = Math.max(d, -slope - o.shell); // open below, so that the eaves stand out
      break;
    }
    default: d = Math.max((X * c + Z * a - a * c) / Math.sqrt(a * a + c * c), (Y * c + Z * b - b * c) / Math.sqrt(b * b + c * c), -Z);
  }
  d -= o.round;
  // Shingles, stones and planks stand out of the surface by up to `deep`.
  if (o.m.relief && d < 1) d -= o.m.relief(local, o);
  if (o.hits) d = Math.max(d, bite(o) * 0.7);
  d *= o.scale;
  if (o.lump && d < o.lump * 3) {
    const f = 1.1 / o.lump;
    d += (noise(x * f, y * f, z * f) - 0.5) * 1.5 * o.lump;
  }
  if (o.hollow) d = Math.max(d, (o.kind === 3 ? a - o.hollow - Math.sqrt(X * X + Y * Y) : Math.min(a - o.hollow - X, b - o.hollow - Y)) * o.scale);
  // What is left of a ruin ends at a ragged height.
  return o.below === undefined ? d : Math.max(d, (z - o.below - 9 * (noise(x * 0.22, y * 0.22, 5) - 0.5)) * 0.5);
}

// The space around the shapes is cut into cells, and each cell remembers which shapes are
// near. FAR is the longest distance that a cell can answer.
const FAR = 3;
let hit = null, inBox = false;
export function space(shapes) {
  const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
  shapes.forEach((o, n) => { o.n = n; for (let i = 0; i < 3; i++) { low[i] = Math.min(low[i], o.at[i] - o.reach * o.scale - 0.1); high[i] = Math.max(high[i], o.at[i] + o.reach * o.scale + 0.1); } });
  low[2] = Math.max(low[2], -0.5);
  const cell = Math.max(1.6, Math.max(...high.map((v, i) => v - low[i])) / 60);
  const count = high.map((v, i) => Math.max(1, Math.ceil((v - low[i]) / cell)));
  const cells = new Array(count[0] * count[1] * count[2]);
  const half = (cell * Math.sqrt(3)) / 2;
  const list = (i, j, k) => {
    const [x, y, z] = [low[0] + (i + 0.5) * cell, low[1] + (j + 0.5) * cell, low[2] + (k + 0.5) * cell], near = half + FAR;
    return shapes.filter((o) => Math.hypot(x - o.at[0], y - o.at[1], z - o.at[2]) - o.reach * o.scale < near && (o.kind === 0 || distance(o, x, y, z) < near * 1.1 + o.lump + (o.m.deep ?? 0)));
  };
  const at = (x, y, z) => {
    const i = Math.floor((x - low[0]) / cell), j = Math.floor((y - low[1]) / cell), k = Math.floor((z - low[2]) / cell);
    if (i < 0 || j < 0 || k < 0 || i >= count[0] || j >= count[1] || k >= count[2]) {
      inBox = false;
      return 0.4 + Math.max(low[0] - x, x - high[0], low[1] - y, y - high[1], low[2] - z, z - high[2], 0);
    }
    inBox = true;
    const n = (k * count[1] + j) * count[0] + i, near = (cells[n] ??= list(i, j, k));
    let best = FAR, soft = 1e9, melt = 0;
    for (let q = 0; q < near.length; q++) {
      const o = near[q], p = o.at;
      const dx = x - p[0], dy = y - p[1], dz = z - p[2], reach = Math.min(best, o.melt ? soft + o.melt : best) + o.reach * o.scale;
      if (dx * dx + dy * dy + dz * dz >= reach * reach && !o.melt) continue;
      const d = distance(o, x, y, z);
      if (d < best) { best = d; hit = o; }
      if (o.melt) {
        const both = Math.max(0, 1 - Math.abs(d - soft) / o.melt);
        soft = Math.min(d, soft) - both * both * o.melt * 0.25;
        melt = 1;
      }
    }
    return melt && soft < best ? soft : best;
  };
  return { at, top: high[2] + 0.1, low, high };
}

// How much sun reaches a point, from 0 to 1. Edges get softer further from what blocks it.
function sunlight(world, x, y, z) {
  let light = 1;
  for (let t = 0.12, i = 0; i < 90; i++) {
    const h = z + SUN[2] * t;
    if (h > world.top) break;
    const d = world.at(x + SUN[0] * t, y + SUN[1] * t, h);
    if (d < 0.015) return 0;
    if (inBox) light = Math.min(light, Math.max((11 * d) / t, d / FAR)); // a cell knows no more than FAR
    t += Math.max(0.12, d * 0.85);
  }
  return light * light * (3 - 2 * light);
}

// How much of the sky a point sees: a few rays in different directions, up to REACH away.
const REACH = 11;
function openness(world, x, y, z, nx, ny, nz, seed, rays) {
  let open = 0;
  for (let i = 0; i < rays; i++) {
    const u = (i + hash(seed, i, 1)) / rays, a = 6.2832 * (hash(seed, 7) + i * 0.618034);
    // The normal plus a point on a ball gives directions that gather around the normal.
    const s = 2 * u - 1, c = Math.sqrt(1 - s * s);
    let dx = nx + c * Math.cos(a), dy = ny + c * Math.sin(a), dz = nz + s;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    let t = 0.2, free = 1;
    for (let k = 0; k < 14 && t < REACH; k++) {
      const h = z + dz * t;
      if (h > world.top) break;
      const d = world.at(x + dx * t, y + dy * t, h);
      if (d < 0.03) { free = Math.min(1, (t / REACH) ** 1.4); break; }
      t += Math.max(0.15, d);
    }
    open += free;
  }
  return open / rays;
}

const tone = (v) => { v *= 0.98; return Math.min(1, (v * (1 + v * 0.16)) / (1 + v * 0.42)); };

// What takes the color of a colony is drawn in grey, and a material says here how much of it does.
// The game then multiplies the grey with the color.
export const dye = { much: 0 };

// Renders shapes to `width` by `height` world units, with `density` image pixels for each.
// `anchor` is where 0, 0, 0 shows. Returns RGBA bytes, and a mask with one byte for each pixel.
// `shadow` is how dark the shadow on the ground is, and `fade` makes everything see-through.
export function render(shapes, { width, height, anchor, density, samples = 3, rays = 3, shadow = 0.62, fade = 1 }) {
  const W = Math.round(width * density), H = Math.round(height * density);
  const picture = new Float32Array(W * H * 4), tint = new Float32Array(W * H);
  const world = space(shapes), step = 1 / (density * samples), top = world.top;
  const color = [0, 0, 0], full = samples * samples;
  // Where the shapes, and their shadows, can show at all.
  const left = world.low[0], right = world.high[0];
  for (let py = 0; py < H * samples; py++) {
    for (let px = 0; px < W * samples; px++) {
      const x = (px + 0.5) * step - anchor[0], v = (py + 0.5) * step - anchor[1];
      const at = ((py / samples) | 0) * W + ((px / samples) | 0), seed = py * W * samples + px;
      let y = 0, z = 0, found = false;
      if (x > left && x < right) {
        // Start where the ray enters the height of the shapes, end at the ground.
        let t = 0;
        const y0 = (v + top * UP) / DOWN, end = top / DOWN;
        for (let i = 0; i < 220 && t < end; i++) {
          y = y0 - UP * t; z = top - DOWN * t;
          const d = world.at(x, y, z);
          if (d < 0.012) { found = true; break; }
          t += d * 0.82;
        }
      }
      if (!found) {
        if (!shadow) continue;
        y = v / DOWN;
        if (y < world.low[1] - 16 || y > world.high[1] + 16) continue;
        const open = openness(world, x, y, 0.05, 0, 0, 1, seed, rays);
        const dark = 1 - (1 - (1 - sunlight(world, x, y, 0.05)) * shadow) * (1 - Math.max(0, 0.96 - open) * 0.8);
        for (let i = 0; i < 3; i++) picture[at * 4 + i] += SHADE[i] * dark;
        picture[at * 4 + 3] += dark;
        continue;
      }
      const e = 0.045;
      let nx = world.at(x + e, y, z) - world.at(x - e, y, z);
      let ny = world.at(x, y + e, z) - world.at(x, y - e, z);
      let nz = world.at(x, y, z + e) - world.at(x, y, z - e);
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      world.at(x, y, z);
      const o = hit;
      const sun = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
      const lit = sun > 0 ? sun * sunlight(world, x + nx * 0.06, y + ny * 0.06, z + nz * 0.06) : 0;
      const open = openness(world, x + nx * 0.05, y + ny * 0.05, z + nz * 0.05, nx, ny, nz, seed, rays);
      const sky = open * (0.62 + 0.38 * nz), ground = open * (0.5 - 0.5 * nz);
      // Halfway between the sun and the viewer.
      const hy = SUN[1] + UP, hz = SUN[2] + DOWN, half = Math.hypot(SUN[0], hy, hz);
      const shine = Math.max(0, nx * SUN[0] + ny * hy + nz * hz) / half;
      // Edges that turn away from the viewer catch some sky, which lifts them off the ground.
      const rim = (1 - Math.max(0, ny * UP + nz * DOWN)) ** 3 * Math.max(0, nz + 0.3) * open;
      toLocal(o, x, y, z);
      const p = [local[0], local[1], local[2]], r = o.r;
      const n = [r[0] * nx + r[3] * ny + r[6] * nz, r[1] * nx + r[4] * ny + r[7] * nz, r[2] * nx + r[5] * ny + r[8] * nz];
      dye.much = 0;
      let gloss = o.m(color, p, n, [x, y, z], o) || 0;
      if (o.hits) {
        toLocal(o, x, y, z);
        const black = 0.93 * burnt(o);
        for (let i = 0; i < 3; i++) color[i] += (0.018 - color[i]) * black;
        dye.much *= 1 - black; gloss *= 1 - black;
      }
      const glint = gloss > 0 ? gloss * (Math.pow(shine, 40) * 1.6 * lit + rim * 0.5 * gloss) : 0;
      for (let i = 0; i < 3; i++) {
        const light = gloss < 0 ? 1.4 : lit * SUNLIGHT[i] + sky * SKY[i] + ground * GROUND[i] + rim * 0.16;
        picture[at * 4 + i] += tone(color[i] * light + glint);
      }
      picture[at * 4 + 3] += 1;
      tint[at] += dye.much;
    }
  }
  return finish(picture, tint, W, H, full, fade);
}

function finish(picture, tint, W, H, full, fade) {
  const bytes = new Uint8Array(W * H * 4), mask = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const alpha = picture[i * 4 + 3];
    if (alpha < 0.012 * full) continue;
    for (let k = 0; k < 3; k++) bytes[i * 4 + k] = Math.round(255 * Math.sqrt(Math.min(1, picture[i * 4 + k] / alpha)));
    bytes[i * 4 + 3] = Math.round((255 * fade * alpha) / full);
    mask[i] = Math.round((255 * tint[i]) / alpha);
  }
  return { width: W, height: H, bytes, mask };
}

// A picture made from a function of the position in world units, which returns
// [red, green, blue, alpha] from 0 to 1.
export function paint(width, height, density, pixel, samples = 2) {
  const W = Math.round(width * density), H = Math.round(height * density);
  const bytes = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const sum = [0, 0, 0, 0];
      for (let s = 0; s < samples * samples; s++) {
        const c = pixel((x + ((s % samples) + 0.5) / samples) / density, (y + (((s / samples) | 0) + 0.5) / samples) / density);
        const a = Math.max(0, Math.min(1, c[3] ?? 1));
        for (let i = 0; i < 3; i++) sum[i] += c[i] * a;
        sum[3] += a;
      }
      if (sum[3] < 0.01) continue;
      for (let i = 0; i < 3; i++) bytes[(y * W + x) * 4 + i] = Math.max(0, Math.min(255, Math.round((255 * sum[i]) / sum[3])));
      bytes[(y * W + x) * 4 + 3] = Math.round((255 * sum[3]) / (samples * samples));
    }
  }
  return { width: W, height: H, bytes };
}
