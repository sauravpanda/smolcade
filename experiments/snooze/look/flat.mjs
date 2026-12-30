// The flat pictures of Five More Minutes: patches, stitches, bars, buttons and effects. Each function
// gives [red, green, blue, alpha] for a point, in pixels of the game.
import { hash, noise, paint } from "../../smolony/look/render.mjs";

const { sin, cos, abs, min, max, hypot, atan2, PI, floor } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
const shade = (c, k) => c.map((v) => clamp(v * k));
const CLEAR = [0, 0, 0, 0];
const boxed = (x, y, w, h, r) => { const p = abs(x) - w + r, q = abs(y) - h + r; return hypot(max(p, 0), max(q, 0)) + min(max(p, q), 0) - r; };
const segment = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return hypot(x - ax - dx * t, y - ay - dy * t); };
const starry = (u, v, r) => { const a = atan2(u, -v), k = (((a / TAU) * 5 + 50.5) % 1) - 0.5; return hypot(u, v) - r * (1 - 1.05 * abs(k)); };
const MAGENTA = (k) => [k, 0, k];

// ---- The quilt: 8 patterns in the colors of 3 beds

const BEDS = [
  { a: ["#3d4f96", "#5a3f86", "#2f6f8c", "#4a5cae"], b: ["#6f86d6", "#8d68bd", "#58a5bb", "#7c8fe0"], thread: "#c9d2ff" },
  { a: ["#7c3a5e", "#8a4a3e", "#5b3a78", "#96503f"], b: ["#b8628a", "#c77f5e", "#8b62ad", "#d08a62"], thread: "#ffdcc4" },
  { a: ["#2c6a62", "#37764a", "#2a5a7a", "#4a7440"], b: ["#53a294", "#66ad72", "#4d8db0", "#84ad62"], thread: "#d8ffe4" },
];
export const patch = (frame, density) => paint(40, 40, density, (x, y) => {
  const bed = BEDS[floor(frame / 8)], n = frame % 8, u = x - 20, v = y - 20, a = rgb(bed.a[n % 4]), b = rgb(bed.b[n % 4]);
  const on = [
    () => 0, () => (hypot(((x + 5) % 10) - 5, ((y + 5) % 10) - 5) < 1.9 ? 0.55 : 0), () => ((x + y) % 10 < 3.4 ? 0.42 : 0),
    () => (starry(u, v, 12) < 0 ? 0.62 : 0), () => (((floor(x / 10) + floor(y / 10)) % 2 ? 0.34 : 0)), () => (abs(u) + abs(v) < 11 && abs(u) + abs(v) > 6 ? 0.5 : abs(u) + abs(v) < 3 ? 0.5 : 0),
    () => (hypot(u, v) < 11 && hypot(u - 5, v - 3) > 9.4 ? 0.7 : 0), () => ((x + 40) % 8 < 1.6 || (y + 40) % 8 < 1.6 ? 0.3 : 0),
  ][n]();
  let c = mix(a, b, on);
  // Woven threads, and a filling that bulges towards the middle.
  c = shade(c, 0.97 + 0.05 * sin(x * 5.2) * sin(y * 5.2) + 0.1 * (noise(x * 0.25 + n * 9, y * 0.25, n) - 0.5));
  const edge = min(20 - abs(u), 20 - abs(v)), puff = smooth(0, 9, edge);
  const light = 0.2 * (clamp(-u / 20) * smooth(8, 0, 20 + u) - clamp(u / 20) * smooth(8, 0, 20 - u) + clamp(-v / 20) * smooth(8, 0, 20 + v) - clamp(v / 20) * smooth(8, 0, 20 - v));
  c = shade(c, 0.66 + 0.36 * puff + light);
  // The seam.
  const along = abs(u) > abs(v) ? y : x, d = abs(edge - 2.6);
  if (d < 0.55 && along % 5 < 3) c = mix(c, rgb(bed.thread), 0.42);
  return [...c, 1];
});

// The way, sewn with white thread. `frame` is 16 * from side + 4 * to side + step; sides: 0 up, 1 right, 2 down, 3 left.
const SIDE = [[0, -20], [20, 0], [0, 20], [-20, 0]];
export const stitch = (frame, density) => paint(40, 40, density, (x, y) => {
  const from = floor(frame / 16), to = floor(frame / 4) % 4, step = frame % 4, u = x - 20, v = y - 20;
  let s, aside;
  const [fx, fy] = SIDE[from], [tx, ty] = SIDE[to];
  if (from === to) return CLEAR;
  if ((from + 2) % 4 === to) { const dx = tx / 20, dy = ty / 20; s = u * dx + v * dy + 20; aside = -u * dy + v * dx; } else {
    const cx = fx + tx, cy = fy + ty, r = hypot(u - cx, v - cy), a0 = atan2(fy - cy, fx - cx), a1 = atan2(ty - cy, tx - cx), a = atan2(v - cy, u - cx);
    let turn = ((a1 - a0 + PI * 3) % TAU) - PI, part = ((a - a0 + PI * 3) % TAU) - PI;
    part /= turn; if (part < -0.06 || part > 1.06) return CLEAR;
    s = part * 40; aside = r - 20;
  }
  const q = ((((s - step * 2.5) % 10) + 10) % 10) - 5, d = hypot(max(abs(q) - 2, 0), aside) - 1.25;
  // Every fourth stitch is a small arrow head.
  if (d < 0) return [...shade(rgb("#fff8e2"), 1.02 - 0.12 * abs(aside)), 0.95];
  return [0.06, 0.04, 0.14, 0.42 * smooth(1.5, 0, d)];
}, 3);

// ---- The room above and below the quilt

const grain = (x, y, base) => shade(rgb(base), 0.8 + 0.22 * noise(x * 0.03, y * 0.5, 3) + 0.14 * noise(x * 0.12, y * 2.2, 5));
export const head = (density) => paint(400, 94, density, (x, y) => {
  if (y < 42) { // the head of the bed, where the numbers are
    let c = grain(x, y, "#5b3524");
    if (y < 3) c = shade(c, 1.5); if (y > 38) c = shade(c, 0.62);
    if (abs(y - 6) < 0.6 || abs(y - 36) < 0.6) c = shade(c, 0.7);
    return [...c, 1];
  }
  // The sheet, folded over the quilt.
  const fold = 87 + 1.6 * sin(x * 0.07) + 1.2 * sin(x * 0.19 + 2);
  if (y > fold) return [0.03, 0.02, 0.1, 0.5 * smooth(fold + 6, fold, y)];
  let c = shade(rgb("#dfe4f4"), 0.88 + 0.16 * smooth(42, 60, y) - 0.2 * smooth(fold - 6, fold, y) + 0.07 * sin(x * 0.11 + y * 0.12) * sin(x * 0.031) + 0.05 * (noise(x * 0.06, y * 0.12, 8) - 0.5));
  if (y > fold - 5 && y < fold - 4 && x % 7 < 4.4) c = rgb("#8b98d6");
  return [...c, 1];
});
export const pillow = (density) => paint(130, 56, density, (x, y) => {
  const u = (x - 65) / 61, v = (y - 28) / 24, d = abs(u) ** 3.4 + abs(v) ** 3.4 + 0.12 * (1 - abs(u)) * abs(v) ** 2;
  if (d > 1) return [0.05, 0.04, 0.15, 0.4 * smooth(1.35, 1, d)];
  const k = 1.02 - 0.34 * smooth(0.35, 1, d) - 0.1 * v - 0.08 * u + 0.05 * sin(u * 9 + v * 4);
  return [...shade(mix(rgb("#ffffff"), rgb("#f4d9e6"), abs(u) > 0.86 ? 1 : 0), k), 1];
});
export const foot = (density) => paint(400, 132, density, (x, y) => {
  if (y < 20) { // where the words are
    const c = shade(rgb("#241d42"), 1.1 - 0.02 * y);
    return [...(y < 1.4 ? rgb("#8d6a3e") : c), 1];
  }
  let c = grain(x, y, "#4a2a1e");
  if (y < 22) c = shade(c, 1.6);
  if (abs(y - 80.5) < 0.6) c = shade(c, 0.6);
  return [...c, 1];
});

// ---- Buttons. 0 is ready, 1 pressed or chosen, 2 cannot be used now

const FACES = { blue: "#4458b8", plum: "#7a48a8", green: "#3d9460", wood: "#8a5a34", card: "#33407f" };
export const button = (w, h, face) => (frame, density) => paint(w, h, density, (x, y) => {
  const u = x - w / 2, v = y - h / 2, down = frame === 1 ? 1.5 : 0, d = boxed(u, v - down + 1, w / 2 - 2.5, h / 2 - 4, 9), base = boxed(u, v - 1.4, w / 2 - 2.5, h / 2 - 3.4, 9);
  const c = frame === 1 ? rgb("#ffc247") : frame === 2 ? rgb("#4c4a63") : rgb(FACES[face]);
  if (d > 0) return base < 0 ? [...shade(c, 0.5), 1] : [0.03, 0.02, 0.08, 0.5 * smooth(2.4, 0, base)];
  if (d > -1.6) return [...shade(c, 1.5 - 0.5 * (y / h)), 1];
  // A quilted face with a seam.
  let k = 1.14 - 0.3 * (y / h) + 0.03 * sin(x * 3) * sin(y * 3);
  if (abs(d + 4) < 0.5 && (x + y) % 5 < 3) return [...mix(c, [1, 1, 1], 0.4), 1];
  return [...shade(c, k), 1];
});
export const panel = (density) => paint(380, 480, density, (x, y) => {
  const d = boxed(x - 190, y - 240, 182, 232, 20);
  if (d > 0) return [0.02, 0.01, 0.08, 0.55 * smooth(8, 0, d)];
  if (d > -3) return [...shade(rgb("#ffd98a"), 1.1 - 0.0012 * y), 1];
  let c = shade(rgb("#262052"), 1.2 - 0.0011 * y + 0.05 * (noise(x * 0.04, y * 0.04, 3) - 0.5));
  if (abs(d + 9) < 0.7 && (x + y) % 9 < 5.4) c = rgb("#8f86d8");
  const cell = hash(floor(x / 26), floor(y / 26), 4), sx = (floor(x / 26) + 0.2 + 0.6 * hash(floor(x / 26), floor(y / 26), 1)) * 26, sy = (floor(y / 26) + 0.2 + 0.6 * hash(floor(x / 26), floor(y / 26), 2)) * 26;
  if (cell > 0.72 && d < -14 && starry(x - sx, y - sy, 2.6) < 0) c = mix(c, rgb("#ffe9a8"), 0.5);
  return [...c, 0.97];
});

// Small signs, 26 by 26: 0 a sewing button (money), 1 sleep, 2 the moon clock, 3 lines (menu), 4 a lock, 5 a cross, 6 sell, 7 turn back, 8 next, 9 and 10 and 11 speeds
export const sign = (i, density) => paint(26, 26, density, (x, y) => {
  const u = x - 13, v = y - 13, r = hypot(u, v), line = rgb("#1d1636");
  const out = (d, c, wide = 1.2) => (d < 0 ? [...shade(c, 1.1 - 0.018 * y), 1] : d < wide ? [...line, 0.95] : CLEAR);
  if (i === 0) { if (r > 10 && r < 11.2) return [...line, 1]; if (r > 11.2) return CLEAR; const holes = hypot(abs(u) - 2.7, abs(v) - 2.7) < 1.5; return [...(holes ? rgb("#7a4212") : shade(rgb(r > 7.6 ? "#ffc845" : "#f2a72e"), 1.12 - 0.02 * (u + v))), 1]; }
  if (i === 1) { const z = (cx, cy, s) => min(segment(u, v, cx - s, cy - s, cx + s, cy - s), segment(u, v, cx + s, cy - s, cx - s, cy + s), segment(u, v, cx - s, cy + s, cx + s, cy + s)); return out(min(z(-3, 3, 5) - 1.9, z(7, -6.6, 2.8) - 1.3), rgb("#a8d8ff")); }
  if (i === 2) return out(max(r - 10, 9 - hypot(u - 5, v + 3)), rgb("#ffe58a"));
  if (i === 3) return out(min(...[-6, 0, 6].map((k) => segment(u, v, -7, k, 7, k))) - 1.6, rgb("#fff4d6"));
  if (i === 4) return out(min(boxed(u, v - 4, 7.4, 5.8, 2), v < 0 ? abs(hypot(u, v + 1.4) - 5) - 1.5 : 9), rgb("#a9a6c4"));
  if (i === 5) return out(min(segment(u, v, -6, -6, 6, 6), segment(u, v, 6, -6, -6, 6)) - 2, rgb("#ffffff"));
  if (i === 6) return out(min(segment(u, v, -7, 6, 7, 6) - 2, segment(u, v, 0, 1, 0, -8) - 2, segment(u, v, 0, -9, -5, -4) - 1.8, segment(u, v, 0, -9, 5, -4) - 1.8), rgb("#ffd36b"));
  if (i === 7) { const a = atan2(v, u); return out(min(a > -2.6 && a < -1.7 ? 9 : abs(r - 8) - 1.9, max(abs(v + 7.4) - (u + 6) * 0.9 - 0.2, u - 1.5, -8 - u) * 0.75, segment(u, v, 0, 0, 0, -4) - 1.1, segment(u, v, 0, 0, 3, 1.4) - 1.1), rgb("#e6d4ff")); }
  const tri = (cx) => max((abs(v) - (7 - (u - cx)) * 0.72) * 0.8, cx - 3 - u), n = i === 8 ? 2 : i - 8;
  return out(min(...Array.from({ length: n }, (_, k) => tri((k - (n - 1) / 2) * 6.4 - 2))), rgb("#fff4d6"));
}, 3);

// ---- What shows how things stand

export const reach = (frame, density) => paint(128, 128, density, (x, y) => {
  const r = hypot(x - 64, y - 64), a = atan2(y - 64, x - 64), c = rgb(frame ? "#ff6a5a" : "#ffffff");
  if (r > 63) return CLEAR;
  if (r > 60.6) return [...c, ((a / TAU) * 36 + 36) % 1 < 0.6 ? 0.95 : 0.2];
  return [...c, 0.11 + 0.1 * smooth(40, 61, r)];
});
export const spot = (frame, density) => paint(44, 44, density, (x, y) => {
  const d = boxed(x - 22, y - 22, 20, 20, 5), c = rgb(["#fff2a0", "#ff6a5a", "#c9a8ff"][frame]);
  if (abs(d + 1.4) < 1.4) return [...c, 1];
  return d < -2 ? [...c, 0.22] : [0.05, 0.03, 0.1, 0.4 * smooth(2, 0, d)];
});
export const frost = (frame, density) => paint(34, 18, density, (x, y) => {
  const u = (x - 17) / 15, v = (y - 9) / 7, r = hypot(u, v), a = atan2(v, u), spikes = 0.8 + 0.2 * abs(sin(a * 5 + 0.4));
  if (frame) return r < 1 ? [...rgb("#d9f6ff"), 0.85 * smooth(1, 0.7, r)] : CLEAR; // frozen
  return r < spikes && r > 0.42 ? [...rgb("#9be4ff"), 0.8 * smooth(0.42, 0.7, r)] : CLEAR;
});
export const drowsy = (frame, density) => paint(22, 22, density, (x, y) => {
  let best = CLEAR;
  for (let i = 0; i < 2; i++) {
    const t = (frame / 4 + i / 2) % 1, s = 1.6 + 2 * t, cx = 6 + 10 * t + sin(t * 6) * 1.4, cy = 18 - 14 * t, d = min(segment(x, y, cx - s, cy - s, cx + s, cy - s), segment(x, y, cx + s, cy - s, cx - s, cy + s), segment(x, y, cx - s, cy + s, cx + s, cy + s));
    if (d < 0.9) return [...rgb("#f0c2ff"), 1 - 0.5 * t];
    if (d < 1.9 && !best[3]) best = [...rgb("#4a2a78"), 0.8 * (1 - 0.5 * t)];
  }
  return best;
}, 3);
// A hand with one finger out. The tip is at 6, 5.
export const hand = (density) => paint(34, 38, density, (x0, y0) => {
  const x = x0 / 1.13, y = y0 / 1.13, d = min(segment(x, y, 7, 6, 11, 18) - 3, segment(x, y, 14, 14, 16, 20) - 2.9, segment(x, y, 19.4, 15, 20.6, 21) - 2.7, segment(x, y, 24, 17.4, 24, 22) - 2.4, segment(x, y, 5, 19, 11, 25) - 2.6, boxed(x - 17, y - 24, 8.6, 6.2, 5));
  if (d < -0.9) return [...shade(rgb("#fff6e2"), 1.02 - 0.008 * y), 1];
  if (d < 0.7) return [...rgb("#33261a"), 1];
  return [0, 0, 0, 0.35 * smooth(3.4, 0.7, d)];
}, 3);

// ---- Effects

// A burst of feathers and fluff that takes the color of what popped.
export const puff = (frame, density) => paint(64, 64, density, (x, y) => {
  const t = (frame + 0.6) / 7, u = x - 32, v = y - 32, grow = 1 - (1 - t) ** 2.4, fade = 1 - t ** 2.2;
  const flash = hypot(u, v) / (17 * (0.5 + grow));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + hash(i, 3) * 0.7, far = (13 + 15 * hash(i, 1)) * grow, px = cos(a) * far, py = sin(a) * far + 7 * t * t, spin = a + t * 3 * (hash(i, 2) - 0.5), dx = u - px, dy = v - py;
    const p = dx * cos(spin) + dy * sin(spin), q = -dx * sin(spin) + dy * cos(spin), r = (4.6 + 2.6 * hash(i, 5)) * (1 - 0.45 * t), d = hypot(p / r, q / (r * 0.46));
    if (d < 1) return i % 3 ? [...MAGENTA(1 - 0.35 * smooth(-0.6, 0.8, q / r)), fade] : [1, 0.98, 0.92, fade];
    if (d < 1.28) return [0.12, 0.06, 0.2, fade * 0.7];
  }
  const ring = abs(flash - 1);
  if (t < 0.55 && ring < 0.16) return [1, 1, 0.94, (1 - t / 0.55) * 0.95];
  if (t < 0.3 && flash < 1) return [1, 1, 0.9, 0.85 - t * 2];
  return CLEAR;
}, 3);
export const bang = (frame, density) => paint(128, 100, density, (x, y) => {
  const t = (frame + 0.5) / 7, u = (x - 64) / 62, v = (y - 50) / 48, r = hypot(u, v), a = atan2(v, u), grow = 1 - (1 - t) ** 3, edge = grow * (0.86 + 0.13 * sin(a * 9 + 1) * (1 - t));
  if (r > edge) return CLEAR;
  const k = r / edge, fade = 1 - t ** 1.7;
  if (k > 0.86) return [1, 0.95, 0.75, fade];
  const n = noise(u * 6 + 9, v * 6, frame * 0.7);
  if (t < 0.35 && k < 0.6) return [1, 1, 0.86, 0.95 * fade];
  return [...mix(rgb("#ffb23f"), rgb("#f0563f"), clamp(n * 1.5 - 0.2 + t)), fade * smooth(0.1 + t * 0.7, 0.5 + t * 0.6, k * 0.8 + n * 0.4)];
});
// One jump of a spark, at an angle of `frame` parts of half a turn. Its length is 60.
export const bolt = (frame, density) => paint(64, 64, density, (x, y) => {
  const n = frame % 16, big = frame >= 16, a = (n / 16) * PI, u = x - 32, v = y - 32, s = u * cos(a) + v * sin(a), q = -u * sin(a) + v * cos(a);
  if (abs(s) > 31) return CLEAR;
  const at = (s + 31) / 62, i = floor(at * 6), f = at * 6 - i, h = (k) => (k <= 0 || k >= 6 ? 0 : (hash(k, n, big ? 7 : 3) - 0.5) * 13), d = abs(q - (h(i) + (h(i + 1) - h(i)) * f)) * 0.8, wide = big ? 2.6 : 1.7;
  if (d < wide * 0.5) return [1, 1, 0.95, 1];
  if (d < wide) return [...rgb(big ? "#ffb63d" : "#fff06a"), 1];
  return [...rgb(big ? "#ff7a2c" : "#7fd4ff"), 0.6 * smooth(wide + 4, wide, d)];
}, 2);
// A ring that grows, in any color. For cold, songs, wind, crowing and ringing.
export const wave = (frame, density) => paint(128, 128, density, (x, y) => {
  const t = (frame + 1) / 7, r = hypot(x - 64, y - 64) / 62, d = abs(r - t), fade = 1 - t ** 2;
  if (r > 1) return CLEAR;
  return d < 0.035 ? [...mix(MAGENTA(1), [1, 1, 1], 0.45), fade] : r < t ? [...MAGENTA(1), fade * 0.42 * smooth(t - 0.45, t, r)] : CLEAR;
});
export const gust = (frame, density) => paint(128, 128, density, (x, y) => {
  const t = (frame + 0.5) / 7, u = x - 64, v = y - 64, r = hypot(u, v) / 62, a = atan2(v, u);
  if (r > 1) return CLEAR;
  for (let i = 0; i < 3; i++) { // three arms that turn outwards
    const q = ((((a + r * 2.6 - t * 5 - (i / 3) * TAU) % TAU) + TAU * 1.5) % TAU) - PI, d = abs(q) * r * 62, on = smooth(t - 0.5, t, r) * smooth(t + 0.12, t, r) * smooth(-2.4, 0, -abs(q));
    if (d < 2.6 * on + 0.2) return [0.92, 1, 0.97, on * (1 - t * 0.6)];
  }
  return CLEAR;
}, 2);
export const fly = (frame, density) => paint(20, 20, density, (x, y) => {
  const r = hypot(x - 10, y - 10), big = frame >= 2, c = rgb(["#fff27a", "#ffe03a", "#ffd9a0", "#ffb84a"][frame]), k = big ? 1.35 : 1;
  if (r < 2.6 * k) return [1, 1, 0.9, 1];
  return [...c, 0.95 * clamp(1 - (r - 2.6 * k) / (6.4 * (big ? 1.05 : 0.9))) ** 1.6];
}, 3);
export const shadow = (density) => paint(24, 12, density, (x, y) => [0.03, 0.02, 0.1, 0.5 * smooth(1, 0.3, hypot((x - 12) / 12, (y - 6) / 6))]);
// The light of the morning, stronger from frame to frame.
export const dawn = (frame, density) => paint(100, 110, density, (x, y) => {
  const t = frame / 7, d = hypot(x / 100, (y - 6) / 110), beam = 0.5 + 0.5 * sin(atan2(y + 20, x + 30) * 16);
  const night = [0.05, 0.03, 0.22, 0.34 * (1 - t) * smooth(0.1, 1.1, hypot((x - 50) / 60, (y - 50) / 66))];
  const day = [1, 0.74, 0.4, t * 0.34 * clamp(1.1 - d) * (0.72 + 0.4 * beam)];
  return day[3] > night[3] ? day : night;
});
export const dream = (frame, density) => paint(100, 110, density, (x, y) => {
  const e = min(x, y, 100 - x, 110 - y), w = 7 + 3.4 * noise(x * 0.09 + frame * 1.3, y * 0.09, frame) + 2 * sin((frame / 4) * TAU);
  return [...mix(rgb("#8f6bff"), rgb("#6fd8ff"), noise(x * 0.05, y * 0.05, frame * 0.5)), 0.8 * clamp(1 - e / w) ** 1.5];
});
// Lines that fly by while time runs backwards.
export const streaks = (frame, density) => paint(100, 110, density, (x, y) => {
  const row = floor(y / 2.2), v = hash(row, 1), at = (hash(row, 2) * 160 + frame * (24 + 50 * v)) % 190 - 60, d = x - at;
  const c = mix(rgb("#8f6bff"), rgb("#c9f2ff"), hash(row, 4)), on = v > 0.35 && d > 0 && d < 46 ? 1 - d / 46 : 0;
  return [...mix(rgb("#2a1c66"), c, on), 0.3 + 0.55 * on];
});
// The clock whose hands run back.
export const clock = (frame, density) => paint(120, 120, density, (x, y) => {
  const u = x - 60, v = y - 60, r = hypot(u, v), a = -(frame / 12) * TAU, b = -(frame / 12) * TAU * 2 + 1.2;
  if (r > 57) return [0.05, 0.02, 0.15, 0.5 * smooth(60, 57, r)];
  if (r > 50) return [...shade(rgb("#ffc845"), 1.15 - 0.004 * y), 1];
  for (let i = 0; i < 12; i++) if (hypot(u - cos((i / 12) * TAU) * 42, v - sin((i / 12) * TAU) * 42) < (i % 3 ? 2 : 3.6)) return [...rgb("#4a3b9c"), 1];
  if (min(segment(u, v, 0, 0, sin(a) * 34, -cos(a) * 34) - 2.4, segment(u, v, 0, 0, sin(b) * 22, -cos(b) * 22) - 3.4, r - 5) < 0) return [...rgb("#2a1c66"), 1];
  return [...shade(rgb("#fbf4ff"), 1.02 - 0.0016 * y), 1];
}, 3);
