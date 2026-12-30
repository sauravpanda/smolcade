// A small renderer for things seen from the side: x points right, y up and z towards the viewer.
// A ray for each part of a pixel walks towards the shapes until it touches one. Every shape is a
// function that says how far a point is from it.
import { hash, noise, paint } from "../../smolony/look/render.mjs";
export { hash, noise, paint };

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const hex = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
const linear = (text) => hex(text).map((v) => v ** 2);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

// ---- Materials: a color for a place on the shape, and how it takes light.
// gloss: how much it shines. soft: how much light goes through it, as through custard. glow: light of its own.
export const plain = (color, more = {}) => { const c = linear(color), grain = more.grain ?? 0.08; return (p) => ({ c: c.map((v) => v * (1 - grain / 2 + grain * noise(p[0] * 0.9, p[1] * 0.9, p[2] * 0.9))), ...more }); };
export const pattern = (pick, more = {}) => (p, n) => { const r = pick(p, n); return Array.isArray(r) ? { c: r, ...more } : { ...more, ...r }; };
export { linear };

// ---- Shapes
const turned = ([a = 0, b = 0, c = 0]) => { // around z, then y, then x
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  return [ca * cb, ca * sb * sc - sa * cc, ca * sb * cc + sa * sc, sa * cb, sa * sb * sc + ca * cc, sa * sb * cc - ca * sc, -sb, cb * sc, cb * cc];
};
const times = (a, b) => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]));
// `f` gives the distance in the shape's own space, `reach` how far it extends from its middle.
export const shape = (f, at, reach, m, { turn = [], melt = 0 } = {}) => ({ f, at, reach, m, melt, scale: 1, r: turned(turn) });
export const ball = (at, r, m, o) => {
  const [a, b, c] = typeof r === "number" ? [r, r, r] : r;
  return shape((x, y, z) => {
    const p = x / a, q = y / b, s = z / c, k = Math.sqrt(p * p + q * q + s * s), g = Math.sqrt((p / a) ** 2 + (q / b) ** 2 + (s / c) ** 2);
    return g < 1e-9 ? -Math.min(a, b, c) : (k * (k - 1)) / g;
  }, at, Math.max(a, b, c), m, o);
};
export const box = (at, [a, b, c], m, o = {}) => { const e = o.round ?? 0.5; return shape((x, y, z) => { const p = Math.abs(x) - a + e, q = Math.abs(y) - b + e, s = Math.abs(z) - c + e; return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(s, 0)) + Math.min(Math.max(p, q, s), 0) - e; }, at, Math.hypot(a, b, c), m, o); };
// Stands along y: radius at the bottom, at the top, half its height.
export const cone = (at, [low, high, half], m, o = {}) => {
  const e = o.round ?? 0.4, k = Math.hypot(2 * half, low - high) / (2 * half);
  return shape((x, y, z) => {
    const t = clamp((y + half) / (2 * half)), p = (Math.sqrt(x * x + z * z) - low - (high - low) * t + e) / k, q = Math.abs(y) - half + e;
    return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - e;
  }, at, Math.hypot(Math.max(low, high), half) + 0.5, m, o);
};
export const ring = (at, [big, thin], m, o) => shape((x, y, z) => Math.hypot(Math.sqrt(x * x + z * z) - big, y) - thin, at, big + thin, m, o);
export const rod = (from, to, r1, r2, m, o) => {
  const [dx, dy, dz] = to.map((v, i) => v - from[i]), l = dx * dx + dy * dy + dz * dz || 1e-9, mid = from.map((v, i) => (v + to[i]) / 2);
  return shape((x, y, z) => {
    const t = clamp((x * dx + y * dy + z * dz) / l + 0.5);
    return Math.hypot(x - dx * (t - 0.5), y - dy * (t - 0.5), z - dz * (t - 0.5)) - r1 - (r2 - r1) * t;
  }, mid, Math.sqrt(l) / 2 + Math.max(r1, r2), m, o);
};
// A bent stick through some points.
export const bent = (points, r1, r2, m, o = {}) => {
  const at = (i) => points[clamp(i, 0, points.length - 1)], fine = [];
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 5; k++) {
    const t = k / 5;
    fine.push([0, 1, 2].map((c) => { const [a, b, d, e] = [at(i - 1)[c] ?? 0, at(i)[c] ?? 0, at(i + 1)[c] ?? 0, at(i + 2)[c] ?? 0]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); }));
  }
  fine.push([0, 1, 2].map((c) => points.at(-1)[c] ?? 0));
  const r = (i) => r1 + ((r2 - r1) * i) / (fine.length - 1);
  return fine.slice(1).map((p, i) => rod(fine[i], p, r(i), r(i + 1), m, { melt: 0.4, ...o }));
};
export function placed(shapes, [x, y, z = 0], turn = 0, scale = 1) {
  const q = turned(Array.isArray(turn) ? turn : [turn]);
  return shapes.flat(9).map((o) => {
    const [a, b, c] = o.at.map((v) => (v ?? 0) * scale);
    return { ...o, at: [q[0] * a + q[1] * b + q[2] * c + x, q[3] * a + q[4] * b + q[5] * c + y, q[6] * a + q[7] * b + q[8] * c + z], r: times(q, o.r), scale: o.scale * scale, melt: o.melt * scale };
  });
}

// ---- Light
const SUN = unit([-0.52, 0.78, 0.6]), WARM = [1.5, 1.36, 1.14], SKY = [0.42, 0.5, 0.64], FLOOR = [0.3, 0.24, 0.17], BACK = unit([0.8, 0.35, -0.45]);
const TILT = (13 * Math.PI) / 180, CT = Math.cos(TILT), ST = Math.sin(TILT);
const LOOK = [0, -ST, -CT], HALF = unit([SUN[0], SUN[1] + ST, SUN[2] + CT]);

let hit = null;
function world(shapes) {
  return (x, y, z) => {
    let best = 1e3, soft = 1e3, melted = false;
    for (let i = 0; i < shapes.length; i++) {
      const o = shapes[i], dx = x - o.at[0], dy = y - o.at[1], dz = z - o.at[2];
      const far = Math.sqrt(dx * dx + dy * dy + dz * dz) - o.reach * o.scale;
      if (far > best + 0.3 && !(o.melt && far < soft + o.melt)) continue;
      let d;
      if (far > 4 * o.scale) d = far; else {
        const r = o.r, k = 1 / o.scale;
        d = o.f((r[0] * dx + r[3] * dy + r[6] * dz) * k, (r[1] * dx + r[4] * dy + r[7] * dz) * k, (r[2] * dx + r[5] * dy + r[8] * dz) * k) * o.scale;
      }
      if (d < best) { best = d; hit = o; }
      if (o.melt) { const both = Math.max(0, 1 - Math.abs(d - soft) / o.melt); soft = Math.min(d, soft) - both * both * o.melt * 0.25; melted = true; }
    }
    return melted && soft < best ? soft : best;
  };
}
const inside = (o, x, y, z) => { const r = o.r, k = 1 / o.scale, dx = (x - o.at[0]) * k, dy = (y - o.at[1]) * k, dz = (z - o.at[2]) * k; return [r[0] * dx + r[3] * dy + r[6] * dz, r[1] * dx + r[4] * dy + r[7] * dz, r[2] * dx + r[5] * dy + r[8] * dz]; };
const tone = (v) => { v *= 1.02; return Math.min(1, (v * (1 + v * 0.2)) / (1 + v * 0.45)); };

// `anchor` is where 0, 0, 0 shows, from the top left. `dyed` makes white parts take the color of the entity.
export function render(list, { width, height, anchor, density, samples = 3, fade = 1, dark = 1 }) {
  const shapes = list.flat(9), W = Math.round(width * density), H = Math.round(height * density), bytes = new Uint8Array(W * H * 4), at = world(shapes), step = 1 / density / samples;
  let near = -1e9, back = 1e9, left = 1e9, right = -1e9;
  for (const o of shapes) { const r = o.reach * o.scale + 0.5; near = Math.max(near, o.at[2] + r + Math.abs(o.at[1]) * ST + r * ST); back = Math.min(back, o.at[2] - r - Math.abs(o.at[1]) * ST - r * ST); left = Math.min(left, o.at[0] - r); right = Math.max(right, o.at[0] + r); }
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    let R = 0, G = 0, B = 0, A = 0, D = 0;
    for (let s = 0; s < samples * samples; s++) {
      const u = (px * samples + (s % samples) + 0.5) * step - anchor[0], v = anchor[1] - (py * samples + ((s / samples) | 0) + 0.5) * step;
      if (u < left || u > right) continue;
      // The picture's up is a little towards the back.
      const ox = u, oy = v * CT + near * ST, oz = -v * ST + near * CT;
      let t = 0, found = false;
      const end = (near - back) * 1.4 + 10;
      for (let i = 0; i < 140 && t < end; i++) { const d = at(ox, oy + LOOK[1] * t, oz + LOOK[2] * t); if (d < 0.012) { found = true; break; } t += d * 0.85; }
      if (!found) continue;
      const x = ox, y = oy + LOOK[1] * t, z = oz + LOOK[2] * t, e = 0.05;
      const n = unit([at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)]);
      at(x, y, z);
      const o = hit, r = o.r, [nx, ny, nz] = n;
      const own = [r[0] * nx + r[3] * ny + r[6] * nz, r[1] * nx + r[4] * ny + r[7] * nz, r[2] * nx + r[5] * ny + r[8] * nz];
      const m = o.m(inside(o, x, y, z), own, [x, y, z]), soft = m.soft ?? 0, gloss = m.gloss ?? 0;
      const facing = nx * SUN[0] + ny * SUN[1] + nz * SUN[2];
      let shadow = 1;
      if (facing > -soft) for (let q = 0.35, i = 0; i < 26 && q < 60; i++) { const d = at(x + nx * 0.08 + SUN[0] * q, y + ny * 0.08 + SUN[1] * q, z + nz * 0.08 + SUN[2] * q); if (d < 0.01) { shadow = 0; break; } shadow = Math.min(shadow, (7 * d) / q); q += Math.max(0.3, d); }
      let open = 1;
      for (const q of [0.6, 1.6, 3.4]) open -= Math.max(0, q - at(x + nx * q, y + ny * q, z + nz * q)) / q * 0.3;
      open = clamp(open, 0.12);
      const sun = Math.max(0, (facing + soft * 0.6) / (1 + soft * 0.6)) * (shadow + soft * 0.35 * (1 - shadow));
      const through = soft * 0.45 * Math.max(0, nx * BACK[0] + ny * BACK[1] + nz * BACK[2] + 0.35);
      const face = Math.max(0, -(ny * LOOK[1] + nz * LOOK[2])), rim = (1 - face) ** 3;
      const shine = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
      const glint = gloss * (shadow * (shine ** 70 * 1.5 + shine ** 14 * 0.13) + rim * 0.35 * open);
      const c = [0, 1, 2].map((i) => {
        const light = sun * WARM[i] + open * (SKY[i] * (0.55 + 0.45 * ny) + FLOOR[i] * (0.55 - 0.45 * ny)) + through * WARM[i] + rim * 0.12 * open;
        return Math.sqrt(tone((m.glow ? m.c[i] * (m.glow + light * 0.5) : m.c[i] * light) * dark + glint * dark));
      });
      const alpha = m.clear === undefined ? 1 : clamp(m.clear + rim * 0.6 + glint);
      // Dyed parts: the light as grey, which the game turns into the color of the entity.
      if (m.dyed) { const grey = Math.min(1, ((c[0] + c[1] + c[2]) / 3) * 1.16); const w = clamp((grey - 0.86) * 4) * 0.8; c[0] = c[2] = grey; c[1] = grey * w; }
      else if (dyedSheet) c[1] = Math.max(c[1], Math.min(c[0], c[2]));
      R += c[0] * alpha; G += c[1] * alpha; B += c[2] * alpha; A += alpha; D++;
    }
    if (!D) continue;
    const i = (py * W + px) * 4;
    bytes[i] = Math.round((255 * R) / A); bytes[i + 1] = Math.round((255 * G) / A); bytes[i + 2] = Math.round((255 * B) / A);
    bytes[i + 3] = Math.round((255 * fade * A) / (samples * samples));
  }
  return { width: W, height: H, bytes };
}
let dyedSheet = false;
// Set while a sprite is drawn that takes the color of its entity, so that nothing else in it does.
export const forDye = (draw) => { dyedSheet = true; try { return draw(); } finally { dyedSheet = false; } };

// Lays pictures of the same size over each other, the first at the bottom.
export function stack(...pictures) {
  const { width, height } = pictures[0], bytes = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height * 4; i += 4) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const { bytes: p } of pictures) {
      const k = p[i + 3] / 255, all = k + a * (1 - k);
      if (!k) continue;
      r = (p[i] * k + r * a * (1 - k)) / all; g = (p[i + 1] * k + g * a * (1 - k)) / all; b = (p[i + 2] * k + b * a * (1 - k)) / all; a = all;
    }
    bytes.set([Math.round(r), Math.round(g), Math.round(b), Math.round(a * 255)], i);
  }
  return { width, height, bytes };
}
