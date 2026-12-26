// A small renderer: turns solid shapes into lit pictures, seen from above at a slant.
//
// A point x, y, z shows at x, y - TILT * z. So the ground keeps its true proportions and
// a sprite fits the map's square cells. X points right, y towards the viewer and z up.
// One unit is one game pixel.

const TILT = 0.75;
const NORM = Math.hypot(1, TILT);
const RAY = [0, -TILT / NORM, -1 / NORM];
const SUN = unit([-0.6, 0.42, 1.25]);

export function unit([x, y, z]) {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

export function hash(x, y = 0, z = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Smooth noise from 0 to 1.
export function noise(x, y, z = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const mix = (a, b, t) => a + (b - a) * t;
  const plane = (k) => mix(mix(hash(X, Y, k), hash(X + 1, Y, k), u), mix(hash(X, Y + 1, k), hash(X + 1, Y + 1, k), u), v);
  return mix(plane(Z), plane(Z + 1), w);
}

// Shapes. `at` is the center, `turn` angles around z, y and x, `m` a material from
// materials.mjs. A lump is a shape with a rough surface, for leaves and rocks.
const rotation = ([a = 0, b = 0, c = 0]) => {
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [ca * cb, ca * sb * sc - sa * cc, ca * sb * cc + sa * sc, sa * cb, sa * sb * sc + ca * cc, sa * sb * cc - ca * sc, -sb, cb * sc, cb * cc];
};
const shape = (kind, at, size, m, { turn = [], lump = 0, round = 0 } = {}, reach) =>
  ({ kind, at, size, m, r: rotation(turn), lump, round, reach: reach + lump + round });
export const ball = (at, size, m, o) => shape(0, at, size, m, o, Math.max(...size));
export const box = (at, size, m, o) => shape(1, at, size, m, o, Math.hypot(...size));
export const cone = (at, [bottom, top, half], m, o) => shape(3, at, [bottom, top, half], m, o, Math.hypot(Math.max(bottom, top), half));
// Roofs stand on `at`: half length, half width, height.
export const gable = (at, size, m, o) => shape(4, at, size, m, o, Math.hypot(...size));
export const spire = (at, size, m, o) => shape(5, at, size, m, o, Math.hypot(...size));
export function rod(from, to, r1, r2, m, lump = 0) {
  const axis = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(...axis) || 1e-6;
  return { kind: 2, at: from.map((v, i) => v + axis[i] / 2), from, axis, length2: length * length, size: [r1, r2, length / 2], m, r: null, lump, round: 0, reach: length / 2 + Math.max(r1, r2) + lump };
}

// Moves, turns (around z) and scales a list of shapes.
export function placed(shapes, [x, y, z = 0], turn = 0, scale = 1) {
  const c = Math.cos(turn) * scale, s = Math.sin(turn) * scale;
  const spin = ([a, b, d]) => [a * c - b * s, a * s + b * c, d * scale];
  const move = (p) => { const q = spin(p); return [q[0] + x, q[1] + y, q[2] + z]; };
  return shapes.map((o) => {
    const n = { ...o, at: move(o.at), size: o.size.map((v) => v * scale), lump: o.lump * scale, round: o.round * scale, reach: o.reach * scale };
    if (o.kind === 2) return { ...n, from: move(o.from), axis: spin(o.axis), length2: o.length2 * scale * scale };
    const [k, q] = [Math.cos(turn), Math.sin(turn)], r = o.r;
    n.r = [k * r[0] - q * r[3], k * r[1] - q * r[4], k * r[2] - q * r[5], q * r[0] + k * r[3], q * r[1] + k * r[4], q * r[2] + k * r[5], r[6], r[7], r[8]];
    n.scale = (o.scale ?? 1) * scale;
    return n;
  });
}

const local = [0, 0, 0];
function toLocal(o, x, y, z) {
  const r = o.r;
  x -= o.at[0]; y -= o.at[1]; z -= o.at[2];
  if (!r) { local[0] = x; local[1] = y; local[2] = z; return; }
  local[0] = r[0] * x + r[3] * y + r[6] * z;
  local[1] = r[1] * x + r[4] * y + r[7] * z;
  local[2] = r[2] * x + r[5] * y + r[8] * z;
}

function distance(o, x, y, z) {
  const [a, b, c] = o.size;
  let d;
  if (o.kind === 2) {
    const f = o.from, v = o.axis;
    const px = x - f[0], py = y - f[1], pz = z - f[2];
    const t = Math.max(0, Math.min(1, (px * v[0] + py * v[1] + pz * v[2]) / o.length2));
    d = Math.sqrt((px - v[0] * t) ** 2 + (py - v[1] * t) ** 2 + (pz - v[2] * t) ** 2) - a - (b - a) * t;
  } else {
    toLocal(o, x, y, z);
    const X = Math.abs(local[0]), Y = Math.abs(local[1]), Z = local[2];
    if (o.kind === 0) {
      const k = Math.sqrt((X / a) ** 2 + (Y / b) ** 2 + (Z / c) ** 2);
      const g = Math.sqrt((X / (a * a)) ** 2 + (Y / (b * b)) ** 2 + (Z / (c * c)) ** 2);
      d = g < 1e-9 ? -Math.min(a, b, c) : (k * (k - 1)) / g;
    } else if (o.kind === 1) {
      const p = X - a, q = Y - b, s = Math.abs(Z) - c;
      d = Math.sqrt(Math.max(p, 0) ** 2 + Math.max(q, 0) ** 2 + Math.max(s, 0) ** 2) + Math.min(Math.max(p, q, s), 0);
    } else if (o.kind === 3) {
      const t = Math.max(0, Math.min(1, (Z + c) / (2 * c)));
      const slope = (a - b) / (2 * c);
      d = Math.max((Math.sqrt(X * X + Y * Y) - a - (b - a) * t) / Math.sqrt(1 + slope * slope), Math.abs(Z) - c);
    } else if (o.kind === 4) {
      d = Math.max(X - a, (Y * c + Z * b - b * c) / Math.sqrt(b * b + c * c), -Z);
    } else {
      d = Math.max((X * c + Z * a - a * c) / Math.sqrt(a * a + c * c), (Y * c + Z * b - b * c) / Math.sqrt(b * b + c * c), -Z);
    }
  }
  if (o.lump && d < o.lump * 3) {
    const f = 1.1 / o.lump;
    d += (noise(x * f, y * f, z * f) - 0.5) * 1.5 * o.lump;
  }
  return o.below === undefined ? d - o.round : Math.max(d - o.round, z - o.below);
}

let hit = null;
function world(shapes, x, y, z) {
  let best = 1e9;
  for (let i = 0; i < shapes.length; i++) {
    const o = shapes[i], p = o.at;
    const far = Math.sqrt((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) - o.reach;
    if (far >= best) continue;
    const d = distance(o, x, y, z);
    if (d < best) { best = d; hit = o; }
  }
  return best;
}

// How much sun reaches a point, from 0 to 1, with soft edges.
function sunlight(shapes, x, y, z, top) {
  let light = 1;
  for (let t = 0.25, i = 0; i < 40; i++) {
    const h = z + SUN[2] * t;
    if (h > top) break;
    const d = world(shapes, x + SUN[0] * t, y + SUN[1] * t, h);
    if (d < 0.02) return 0;
    light = Math.min(light, (7 * d) / t);
    t += Math.max(0.15, d * 0.9);
  }
  return light;
}

// Renders shapes to `width` by `height` game pixels, with `density` image pixels for each.
// `anchor` is where 0, 0, 0 shows. Returns one picture for each team, as RGBA bytes.
// A shape with `below` ends at that height.
export function render(shapes, { width, height, anchor, density, samples = 2, teams = 1, shadow = 0.42 }) {
  const W = Math.round(width * density), H = Math.round(height * density);
  const pictures = Array.from({ length: teams }, () => new Float32Array(W * H * 4));
  const top = Math.max(...shapes.map((o) => o.at[2] + o.reach)) + 0.1;
  const step = 1 / (density * samples);
  const color = [0, 0, 0];
  for (let py = 0; py < H * samples; py++) {
    for (let px = 0; px < W * samples; px++) {
      const x = (px + 0.5) * step - anchor[0], sy = (py + 0.5) * step - anchor[1];
      const at = ((py / samples) | 0) * W + ((px / samples) | 0);
      // Shapes that this ray may touch at all.
      const near = shapes.filter((o) => Math.hypot(x - o.at[0], (sy - o.at[1] + TILT * o.at[2]) / NORM) < o.reach + 0.05);
      let t = 0, y = 0, z = 0, found = false;
      const end = top * NORM;
      if (near.length) {
        for (let i = 0; i < 90 && t < end; i++) {
          z = top + RAY[2] * t; y = sy + TILT * z;
          const d = world(near, x, y, z);
          if (d < 0.02) { found = true; break; }
          t += d * 0.85;
        }
      }
      if (!found) {
        const light = shadow ? sunlight(shapes, x, sy, 0.02, top) : 1;
        const dark = (1 - light) * shadow;
        for (const picture of pictures) picture[at * 4 + 3] += dark;
        continue;
      }
      const o = hit, e = 0.06;
      let nx = world(near, x + e, y, z) - world(near, x - e, y, z);
      let ny = world(near, x, y + e, z) - world(near, x, y - e, z);
      let nz = world(near, x, y, z + e) - world(near, x, y, z - e);
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const sun = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
      const lit = sun > 0 ? sun * sunlight(shapes, x + nx * 0.1, y + ny * 0.1, z + nz * 0.1, top) : 0;
      let open = 0;
      for (const r of [0.6, 1.6]) open += Math.min(1, Math.max(0, world(shapes, x + nx * r, y + ny * r, z + nz * r) / r)) / 2;
      const sky = (0.36 + 0.24 * nz) * (0.35 + 0.65 * open);
      // Halfway between the sun and the viewer.
      const shine = Math.max(0, nx * -0.33 + ny * 0.57 + nz * 0.95) / 1.156;
      toLocal(o, x, y, z);
      const scale = o.scale ?? 1;
      const p = [local[0] / scale, local[1] / scale, local[2] / scale];
      for (let team = 0; team < teams; team++) {
        color[0] = color[1] = color[2] = 0;
        let gloss = o.m(color, p, [nx, ny, nz], [x, y, z], team) || 0;
        if (o.below - z < 0.1) { // the inside of something unfinished
          gloss = 0;
          [0.17, 0.115, 0.065].forEach((v, i) => { color[i] = v * (0.7 + 0.6 * noise(x * 1.3, y * 1.3, 4)); });
        }
        const glint = Math.pow(shine, 24) * Math.abs(gloss) * (lit > 0.05 ? 1 : 0.2);
        const picture = pictures[team];
        for (let i = 0; i < 3; i++) {
          const light = gloss < 0 ? 1 : lit * [1.22, 1.12, 0.94][i] + sky * [0.88, 1, 1.2][i];
          picture[at * 4 + i] += Math.min(1, color[i] * light + (gloss > 0 ? glint : 0));
        }
        picture[at * 4 + 3] += 1;
      }
    }
  }
  return pictures.map((picture) => {
    const bytes = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const alpha = picture[i * 4 + 3];
      if (alpha < 0.02) continue;
      for (let k = 0; k < 3; k++) bytes[i * 4 + k] = Math.round(255 * Math.sqrt(Math.min(1, picture[i * 4 + k] / alpha)));
      bytes[i * 4 + 3] = Math.round((255 * alpha) / (samples * samples));
    }
    return { width: W, height: H, bytes };
  });
}

// A picture made from a function of the position in game pixels, which returns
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
