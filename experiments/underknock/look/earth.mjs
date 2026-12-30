// The earth of Underknock: five kinds, each a surface with heights that is lit from the upper left.
// The pattern repeats after 6 cells, so that neighbours fit together everywhere.
import { hash } from "../../smolony/look/render.mjs";

export const CELL = 30, SIZE = 180;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const rgb = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
export const shade = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)];

const wrap = (v, n) => ((v % n) + n) % n;
// Smooth noise that repeats after SIZE. `n` is how many bumps fit into it.
export function bumps(x, y, n, seed = 0, m = n) {
  const u = (x / SIZE) * n, v = (y / SIZE) * m, X = Math.floor(u), Y = Math.floor(v);
  let p = u - X, q = v - Y;
  p *= p * (3 - 2 * p); q *= q * (3 - 2 * q);
  const at = (i, j) => hash(wrap(X + i, n), wrap(Y + j, m), seed);
  const a = at(0, 0), b = at(1, 0), c = at(0, 1), d = at(1, 1);
  const top = a + (b - a) * p;
  return top + (c + (d - c) * p - top) * q;
}
const rough = (x, y, n, seed) => bumps(x, y, n, seed) * 0.55 + bumps(x, y, n * 2, seed + 1) * 0.3 + bumps(x, y, n * 4, seed + 2) * 0.15;
// Lumps, as of clods or stones: how far to the nearest middle and to the next one, and which it is.
export function lumps(x, y, n, seed = 0, squash = 1) {
  const u = (x / SIZE) * n, m = Math.round(n * squash), v = (y / SIZE) * m, X = Math.floor(u), Y = Math.floor(v);
  let one = 9, two = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const a = wrap(X + i, n), b = wrap(Y + j, m), k = hash(a, b, seed);
    const dx = X + i + 0.15 + 0.7 * hash(a, b, seed + 1) - u, dy = Y + j + 0.15 + 0.7 * hash(a, b, seed + 2) - v, d = Math.hypot(dx, dy);
    if (d < one) { two = one; one = d; id = k; } else if (d < two) two = d;
  }
  return { one, two, id, edge: two - one };
}

// Each kind gives height and color, and `glow` for what shines by itself.
const KINDS = [
  // Garden soil: soft clods, pebbles, and fine pale roots.
  (x, y) => {
    const w = 5 * (bumps(x, y, 12, 5) - 0.5), a = lumps(x + w, y - w, 11, 11, 1), g = rough(x, y, 24, 20);
    const crumbs = lumps(x - w, y + w, 26, 15);
    let h = 1.7 * smooth(0, 0.6, a.edge) + 2.6 * g + 0.8 * smooth(0, 0.5, crumbs.edge), c = mix(rgb("#6b4226"), rgb("#a06c3e"), clamp(0.2 + 0.45 * a.id * smooth(0, 0.4, a.edge) + 0.7 * (g - 0.35)));
    c = shade(c, 0.8 + 0.24 * smooth(0, 0.4, a.edge));
    const p = lumps(x, y, 9, 40);
    const size = 0.1 + 0.16 * bumps(x, y, 30, 41);
    if (p.id > 0.72 && p.one < size) { h += 1.7 * Math.sqrt(1 - (p.one / size) ** 2); c = mix(rgb("#a89a86"), rgb("#c9b89a"), hash(p.id * 999)); }
    const r = Math.abs(bumps(x, y, 7, 60, 4) - 0.5), t = Math.abs(bumps(x, y, 4, 64, 7) - 0.5);
    const root = Math.max(smooth(0.016, 0.006, r) * smooth(0.45, 0.6, bumps(x, y, 6, 61)), smooth(0.014, 0.005, t) * smooth(0.5, 0.65, bumps(x, y, 6, 66)));
    return { h: h + root * 1.2, c: mix(c, rgb("#c79a63"), root * 0.75) };
  },
  // Chalk: pale layers with cracks, dark flints and small spirals.
  (x, y) => {
    const w = 9 * (bumps(x, y, 5, 5) - 0.5), a = lumps(x, y + w, 6, 71, 1.7), g = rough(x, y, 22, 25), layer = bumps(x * 0 + 3, y + w, 1, 80, 14);
    let h = 2.6 * smooth(0, 0.16, a.edge) + 1.2 * g, c = shade(mix(rgb("#cfc4a6"), rgb("#efe7cd"), 0.55 * layer + 0.45 * a.id), 0.84 + 0.16 * smooth(0, 0.12, a.edge));
    const p = lumps(x, y, 7, 47, 1.3);
    if (p.id > 0.8) { const d = p.one / (0.2 + 0.06 * bumps(x, y, 40, 9)); if (d < 1) { h += 3 * Math.sqrt(1 - d * d); c = mix(rgb("#4d4a50"), rgb("#8b8782"), smooth(0.6, 1, d)); } }
    if (p.id < 0.1 && p.one < 0.24) { const s = Math.sin(p.one * 95 + 2); h += 0.9 * s; c = shade(rgb("#c9a877"), 0.95 + 0.1 * s); }
    return { h, c };
  },
  // Slate below the water: flat wet plates, blue and green, with rust and small shells.
  (x, y) => {
    const w = 6 * (bumps(x, y, 6, 5) - 0.5), a = lumps(x + y * 0, y + w, 5, 90, 2.4), g = rough(x, y, 20, 95);
    let h = 3.2 * smooth(0, 0.14, a.edge) + 1.8 * a.id + 0.9 * g, c = shade(mix(rgb("#2b5a63"), rgb("#4b8a86"), 0.65 * a.id + 0.35 * g), 0.7 + 0.36 * smooth(0, 0.12, a.edge));
    c = mix(c, rgb("#a5673f"), 0.55 * smooth(0.62, 0.8, bumps(x, y, 7, 99)) * smooth(0.3, 0.7, g));
    const p = lumps(x, y, 12, 102);
    if (p.id > 0.84 && p.one < 0.2) { h += 1.5 * (1 - p.one / 0.2); c = mix(rgb("#e8e0cf"), rgb("#8fb9b0"), p.one / 0.2); }
    return { h, c };
  },
  // The soft dark: velvet humus with threads that shine a little.
  (x, y) => {
    const w = 8 * (bumps(x, y, 8, 5) - 0.5), a = lumps(x + w, y + w, 8, 120), g = rough(x, y, 18, 125);
    const h = 3 * Math.sqrt(clamp(1 - a.one * 1.1)) + 1.2 * g;
    let c = shade(mix(rgb("#3f2850"), rgb("#6d4577"), 0.6 * a.id + 0.4 * g), 0.62 + 0.45 * smooth(0, 0.3, a.edge));
    const t = Math.min(Math.abs(bumps(x, y, 6, 130) - 0.5), Math.abs(bumps(x, y, 5, 133) - 0.5) * 1.1), line = smooth(0.03, 0.004, t) * smooth(0.35, 0.6, bumps(x, y, 7, 131));
    c = mix(c, rgb("#5ff0cf"), line * 0.8);
    const p = lumps(x, y, 10, 137), dot = p.id > 0.86 ? smooth(0.12, 0.05, p.one) : 0;
    return { h, c: mix(c, rgb("#a8ffe6"), dot), glow: Math.max(line * 0.5, dot) };
  },
  // Basalt over a fire: dark blocks, and light in the cracks between some of them.
  (x, y) => {
    const w = 5 * (bumps(x, y, 9, 5) - 0.5), a = lumps(x + w, y - w, 7, 150), g = rough(x, y, 26, 155);
    const h = 3.6 * smooth(0, 0.2, a.edge) + 1.4 * g + 1.4 * a.id;
    let c = shade(mix(rgb("#3c3238"), rgb("#6b555a"), 0.6 * a.id + 0.4 * g), 0.7 + 0.35 * smooth(0, 0.2, a.edge));
    const hot = smooth(0.42, 0.66, bumps(x, y, 5, 160)), line = smooth(0.11, 0.015, a.edge) * hot;
    c = mix(c, rgb("#8c3a22"), hot * 0.35 * smooth(0.5, 0.1, a.edge));
    c = mix(c, mix(rgb("#ff5a1f"), rgb("#ffd06a"), smooth(0.6, 1, line)), smooth(0.1, 0.7, line));
    return { h, c, glow: smooth(0.1, 0.7, line) };
  },
  // Old paving, which nobody laid: large grey blocks.
  (x, y) => {
    const row = Math.floor(y / 15), u = wrap(x + (row % 2) * 15 + 4 * (hash(row, 3) - 0.5), 30), v = wrap(y, 15), e = Math.min(u, 30 - u, v, 15 - v), id = hash(Math.floor((x + (row % 2) * 15) / 30), row, 8), g = rough(x, y, 30, 170);
    return { h: 3 * smooth(0.3, 2.4, e) + 1.4 * g, c: shade(mix(rgb("#6b6a78"), rgb("#8f8d96"), 0.6 * id + 0.5 * (g - 0.3)), 0.55 + 0.45 * smooth(0.2, 1.6, e)) };
  },
];

// The color of a point of kind `n`, lit. `lift` adds a height of your own, for edges.
const L = [-0.5, -0.62, 0.6];
export function lit(n, x, y, lift = null) {
  const e = 0.35, at = KINDS[n], p = at(x, y), high = (a, b) => at(a, b).h + (lift ? lift(a, b) : 0);
  const h = p.h + (lift ? lift(x, y) : 0), dx = (h - high(x + e, y)) / e, dy = (h - high(x, y + e)) / e, l = Math.hypot(dx, dy, 1.5);
  const light = Math.max(0, (dx * L[0] + dy * L[1] + 1.5 * L[2]) / l);
  const k = 0.42 + 0.98 * light, glow = p.glow ?? 0;
  return mix(shade(p.c, k), p.c, glow);
}
// The wall behind: the same stuff, further away and out of the light.
const BACK = ["#2c1c16", "#5b5348", "#12303a", "#1d1230", "#1f1418", "#2a2a33"].map(rgb);
export function back(n, x, y) {
  const c = lit(n, x + 71, y + 37), grey = (c[0] + c[1] + c[2]) / 3;
  return mix(mix([grey, grey, grey], c, 0.7).map((v) => v * 0.42), BACK[n], 0.5);
}

// The edge of the earth around an open cell. `sides` has a bit for each solid neighbour: 1 above,
// 2 right, 4 below, 8 left, then the corners 16 upper right, 32 lower right, 64 lower left, 128
// upper left. It grows a little into the cell, throws a shadow, and shows light on top.
export function rim(n, sides, x, y) {
  const T = CELL, far = [];
  const has = (bit) => (sides & bit) !== 0;
  if (has(1)) far.push([y, 1]); if (has(2)) far.push([T - x, 2]); if (has(4)) far.push([T - y, 4]); if (has(8)) far.push([x, 8]);
  const corner = (bit, a, b, dx, dy) => { if (has(bit) && !has(a) && !has(b)) far.push([Math.hypot(dx, dy) * 0.94, bit]); };
  corner(16, 1, 2, T - x, y); corner(32, 2, 4, T - x, T - y); corner(64, 4, 8, x, T - y); corner(128, 8, 1, x, y);
  if (!far.length) return [0, 0, 0, 0];
  // Neighbours flow into each other, so that inner corners are round.
  let d = 1e9;
  for (const [v] of far) { const k = clamp(0.5 + (0.5 * (d - v)) / 7); d = d > 1e8 ? v : d + (v - d) * k - 7 * k * (1 - k) * 0.6; }
  // Even at the borders of the cell, where the next cell goes on.
  const wave = 1.7 * Math.sin((x / T) * Math.PI * 4 + 1) * Math.sin((y / T) * Math.PI * 2) + 2.2 * (bumps(x * 2, y * 2, 24, 200 + n) - 0.5) * Math.min(1, x / 4, (T - x) / 4, y / 4, (T - y) / 4);
  const deep = 3.6 + wave - d;
  if (deep > 0) {
    const lift = (a, b) => 0;
    let c = lit(n, x, y, lift);
    const [, side] = far.reduce((a, b) => (b[0] < a[0] ? b : a));
    // The upper side of a floor catches the light, a ceiling does not.
    const top = side & 100 ? 1 : 0, rimlight = smooth(1.9, 0.2, deep);
    c = top ? mix(shade(c, 1.1), n === 1 ? [1, 0.98, 0.9] : shade(c, 1.75), rimlight * 0.6) : shade(c, 1 - 0.45 * rimlight - (side & 145 ? 0.12 : 0));
    return [...c, smooth(0, 0.7, deep)];
  }
  return [0.02, 0.01, 0.03, 0.62 * smooth(-11, 0, deep) ** 1.6];
}

// The last of kind `n` in the first row of the next kind: tongues and crumbs, with a shadow below them.
export function seam(n, x, y) {
  const row = [0, 60, 0, 0][n]; // where the pattern stands in that row
  const deep = 2 + 15 * bumps(x, 10, 9, 210 + n) + 7 * bumps(x, 10, 26, 220 + n) + 2.5 * bumps(x, y * 2, 60, 230 + n) - y;
  if (deep > 0) return [...shade(lit(n, x, y + row), 1 - 0.35 * smooth(3, 0, deep)), smooth(0, 0.7, deep)];
  return [0.02, 0.01, 0.03, 0.4 * smooth(-6, 0, deep) ** 1.5];
}

// Only corners between two open sides matter, which leaves 47 pictures.
export const SHAPES = [];
export const shapeOf = (sides) => {
  if (sides & 3) sides &= ~16; if (sides & 6) sides &= ~32; if (sides & 12) sides &= ~64; if (sides & 9) sides &= ~128;
  return sides;
};
for (let i = 0; i < 256; i++) if (shapeOf(i) === i) SHAPES.push(i);
