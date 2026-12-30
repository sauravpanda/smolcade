// The flat pictures: sky, hills, ground, dust, signs and buttons. Each is a function that gives
// [red, green, blue, alpha] for a point, in units of the game.
import { clamp, hash, hex, mix, noise, paint, smooth } from "./render.mjs";

const CLEAR = [0, 0, 0, 0], TAU = Math.PI * 2;
const boxed = (x, y, w, h, r) => { const p = Math.abs(x) - w + r, q = Math.abs(y) - h + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r; };
const shade = (c, k) => c.map((v) => clamp(v * k));
const over = (under, c, a) => { const all = a + under[3] * (1 - a); return all <= 0 ? CLEAR : [...[0, 1, 2].map((i) => (c[i] * a + under[i] * under[3] * (1 - a)) / all), all]; };
const segment = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
// Noise that repeats after `wide`.
const round = (x, wide, cells, seed, y = 0) => { const a = (x / wide) * TAU, r = cells / TAU; return noise(50 + Math.cos(a) * r, 50 + Math.sin(a) * r, seed + y); };

// ---- The sky: a glow above the horizon that takes the color of its entity
export const glow = (density) => paint(16, 200, density, (x, y) => [1, 0, 1, smooth(0, 1, y / 200) ** 1.3]);
export const sun = (night, density) => paint(90, 90, density, (x, y) => {
  const r = Math.hypot(x - 45, y - 45);
  if (!night) return [1, 0.97, 0.78, Math.max(smooth(20, 18.6, r), 0.5 * Math.max(0, 1 - r / 45) ** 2)];
  // The moon is a biscuit, and somebody had a bite.
  const bite = Math.hypot(x - 60, y - 34) - 11 - 1.4 * Math.sin(Math.atan2(y - 34, x - 60) * 7), hole = Math.min(...[[36, 38], [45, 56], [52, 47], [33, 50]].map(([a, b]) => Math.hypot(x - a, y - b)));
  const face = smooth(20.6, 19.4, r + 0.5 * Math.sin(Math.atan2(y - 45, x - 45) * 18)) * smooth(-0.5, 0.7, bite);
  return over([0.8, 0.82, 1, 0.32 * Math.max(0, 1 - r / 45) ** 2], shade(hex("#ffe9b8"), hole < 1.7 ? 0.7 : 0.88 + 0.12 * noise(x * 0.4, y * 0.4)), face);
});
export const stars = (density) => paint(320, 240, density, (x, y) => {
  let a = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const u = Math.floor(x / 26) + i, v = Math.floor(y / 26) + j, k = hash((u + 1200) % 12 === 0 && 320 % 26 ? 0 : u, v, 3); if (k > 0.45) { const d = Math.hypot(x - (u + 0.2 + 0.6 * hash(u, v, 1)) * 26, y - (v + 0.2 + 0.6 * hash(u, v, 2)) * 26), r = 0.5 + k * 0.9; a = Math.max(a, smooth(r, r * 0.4, d), 0.35 * Math.max(0, 1 - d / (r * 4)) ** 2); } }
  return [1, 0.97, 0.86, a * smooth(240, 120, y) * smooth(0, 10, x) * smooth(320, 310, x)];
});
export const haze = (i, density) => paint(150, 50, density, (x, y) => {
  let d = 1e9;
  for (let k = 0; k < 7; k++) { const cx = 28 + k * 15.6 + 5 * hash(i, k), r = 9 + 12 * Math.sin(((k + 0.5) / 7) * Math.PI) * (0.7 + 0.5 * hash(i, k, 1)); d = Math.min(d, Math.hypot((x - cx), (y - 36) * 1.1) - r); }
  d = Math.max(d, y - 38);
  return [...mix([1, 1, 1], [0.86, 0.9, 0.97], smooth(12, 38, y)), 0.85 * smooth(0.8, -0.8, d)];
});

// ---- Hills: 480 wide, 170 high. They go down to nothing at both ends and stand 390 apart, so that
// one always rises from behind another, also where the land changes
const EDGE = 0.36; // how high the low parts are
const FAR = ["#8fcf9a", "#c783b8", "#e8b27a", "#b9d3ee", "#2f2c58"], FAR2 = ["#b6e0b0", "#dfa9cc", "#f6d3a0", "#e6f2fb", "#3d3a6c"];
const NEAR = ["#5fae5a", "#8e4a86", "#c98142", "#8fb6df", "#211d42"], NEAR2 = ["#86c96a", "#b265a0", "#e0a35c", "#dcecf8", "#2f2a57"];
function outline(land, near, x) {
  const s = land * 10 + (near ? 5 : 0), ends = smooth(0, 70, x) * smooth(480, 410, x);
  const soft = (cells, seed) => round(x, 480, cells, s + seed) - 0.5;
  let h = 0;
  if (land === 0) h = 0.55 * soft(4, 1) + 0.18 * soft(9, 2) + 0.12;
  if (land === 1) { h = 0.3 * soft(4, 1); for (const [c, r, up] of near ? [[130, 34, 0.24], [330, 46, 0.32]] : [[90, 40, 0.34], [210, 56, 0.5], [370, 48, 0.4]]) h = Math.max(h, up * Math.sqrt(Math.max(0, 1 - ((x - c) / r) ** 2)) + 0.03); }
  if (land === 2) for (const [c, r, up] of near ? [[120, 52, 0.26], [340, 70, 0.36]] : [[100, 46, 0.5], [230, 40, 0.34], [360, 62, 0.58]]) h = Math.max(h, up * smooth(r + 9, r - 4, Math.abs(x - c)) + 0.02 * soft(40, 3));
  if (land === 3) for (const [c, r, up] of near ? [[110, 90, 0.34], [330, 110, 0.42]] : [[90, 90, 0.5], [230, 110, 0.72], [390, 85, 0.52]]) h = Math.max(h, up * (Math.max(0, 1 - Math.abs(x - c) / r) ** 0.86) + 0.05 * soft(26, 4));
  if (land === 4) for (const [c, r, up, neck] of near ? [[90, 26, 0.34, 0.1], [160, 20, 0.22, 0.05], [300, 34, 0.44, 0.08], [390, 24, 0.28, 0.1]] : [[70, 30, 0.46, 0.1], [140, 22, 0.62, 0.12], [230, 36, 0.4, 0.06], [310, 24, 0.66, 0.1], [390, 32, 0.5, 0.08]]) {
    const k = Math.abs(x - c); h = Math.max(h, k < r * 0.62 ? up + neck : k < r ? up * smooth(r + 0.5, r - 3, k) : 0);
  }
  return (EDGE + h * ends) * 150 * Math.sin((Math.min(1, x / 95, (480 - x) / 95) * Math.PI) / 2);
}
export const hills = (land, near, density) => paint(480, 170, density, (x, y) => {
  const up = 170 - y, top = outline(land, near, x), d = top - up;
  if (d < -1) return CLEAR;
  const [low, high] = near ? [NEAR[land], NEAR2[land]] : [FAR[land], FAR2[land]];
  const slope = clamp((outline(land, near, x + 2) - top) / 2, -1.2, 1.2); // the sun stands on the left
  let c = mix(hex(low), hex(high), clamp(0.55 - d / 110 + slope * 0.55));
  if (land === 3 && d < 13 + 9 * noise(x * 0.14, 3) - Math.abs(slope) * 2) c = mix(c, [1, 1, 1], near ? 0.75 : 0.6);
  if (land === 2) c = shade(c, 1 + 0.07 * Math.sin(up * 0.42 + 2 * noise(x * 0.03, up * 0.05)));
  if (land === 1) c = mix(c, [1, 0.85, 0.95], 0.35 * smooth(9, 3, Math.hypot(((x + 20) % 120) - 60, (d - 14) * 1.6)));
  if (land === 0 && near) c = shade(c, 0.95 + 0.1 * noise(x * 0.3, up * 0.5));
  if (land === 4) { const lit = hash(Math.floor(x / 24), Math.floor(up / 26), near ? 1 : 2) > 0.8; if (lit && d > 14) c = mix(c, hex("#ffbf5e"), 0.5 * smooth(9, 1, Math.hypot((x % 24) - 12, ((up % 26) - 13)))); }
  return [...mix(c, hex(high), 0.35 * smooth(70, 0, up)), smooth(-0.6, 0.6, d)];
});

// ---- The ground: 240 wide, 70 high, its surface 10 below the top
const crumb = (x, y, size, seed) => { const u = Math.floor(x / size), v = Math.floor(y / size); let d = 1e9; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = ((u + i) % Math.round(240 / size) + Math.round(240 / size)) % Math.round(240 / size), h = hash(a, v + j, seed); if (h > 0.4) d = Math.min(d, Math.hypot(x - (u + i + 0.2 + 0.6 * hash(a, v + j, seed + 1)) * size, y - (v + j + 0.2 + 0.6 * hash(a, v + j, seed + 2)) * size) - size * 0.28 * h); } return d; };
export const ground = (land, density) => paint(240, 70, density, (x, y) => {
  const d = y - 10, n = (cells, seed, k = 0) => round(x, 240, cells, seed, y * k);
  if (land === 0) {
    // Sponge cake under a lawn.
    const blade = 5 * Math.abs(Math.sin((x / 240) * TAU * 24 + 2 * n(20, 1))) * (0.5 + n(60, 2)), turf = 9 + 5 * n(26, 3);
    if (d < -blade) return CLEAR;
    if (d < turf) return [...shade(mix(hex("#9bd957"), hex("#4f9e3a"), clamp((d + 4) / 12)), 0.92 + 0.16 * n(120, 4, 0.7)), smooth(-blade - 0.6, -blade + 0.6, d)];
    const hole = crumb(x, y, 8, 11);
    return [...shade(mix(hex("#e9b566"), hex("#c98a3f"), clamp((d - 8) / 50)), (d < turf + 2.5 ? 0.78 : 1) * (hole < 0 ? 0.84 : 1) * (0.94 + 0.12 * n(90, 5, 0.8))), 1];
  }
  if (land === 1) {
    const drip = 9 + 9 * n(18, 6) ** 2 * 2, top = -2.5 * n(14, 7);
    if (d < top) return CLEAR;
    if (d < drip) return [...mix(shade(hex("#f06aa0"), 1.05), hex("#a8265f"), clamp((d - top) / 16) + 0.2 * (n(40, 8, 0.3) - 0.5)).map((v) => clamp(v + 0.32 * smooth(1.4, 0.2, Math.abs(d - top - 2.4 - n(30, 9))))), smooth(top - 0.5, top + 0.7, d)];
    const layer = Math.floor((d + 2 * n(8, 10)) / 11) % 2;
    return [...shade(hex(layer ? "#7b3a66" : "#95497b"), (d < drip + 2 ? 0.75 : 1) * (0.92 + 0.16 * n(80, 12, 0.6))), 1];
  }
  if (land === 2) {
    const top = -1.5 * n(20, 13);
    if (d < top) return CLEAR;
    const hole = crumb(x, y, 10, 21), crust = smooth(12 + 4 * n(16, 14), 4, d);
    return [...shade(mix(hex("#f2cd8b"), hex("#a8602a"), crust), (hole < 0 && d > 8 ? 0.86 : 1) * (0.92 + 0.16 * n(110, 15, 0.7)) * (crumb(x, y, 5, 25) < 0 && d < 9 ? 1.18 : 1)), smooth(top - 0.5, top + 0.6, d)];
  }
  if (land === 3) {
    const drip = 13 + 14 * n(16, 16) ** 2 * 1.6, top = -3 * n(10, 17);
    if (d < top) return CLEAR;
    const rain = crumb(x, y, 9, 31);
    if (d < drip) return rain < -0.7 && d > 4 ? [...hex(["#ff6f91", "#5cc6d8", "#ffd05a", "#a98be0"][Math.floor(hash(Math.floor(x / 9), Math.floor(y / 9)) * 4)]), 1] : [...mix([1, 1, 1], hex("#bcd9f2"), clamp((d - top) / 24)), smooth(top - 0.5, top + 0.7, d)];
    return [...shade(hex(Math.floor((d + 3 * n(8, 18)) / 15) % 2 ? "#a7dccb" : "#f7b9cb"), (d < drip + 2 ? 0.84 : 1) * (0.94 + 0.12 * n(60, 19, 0.5))), 1];
  }
  if (d < 0) return CLEAR;
  const plank = Math.floor(x / 80), grain = Math.sin(y * 1.1 + 6 * noise(x * 0.02 + plank * 9, y * 0.12, plank));
  const seam = Math.min(x % 80, 80 - (x % 80));
  return [...shade(mix(hex("#7a4f45"), hex("#4b2f3a"), clamp(0.5 + 0.35 * grain)), (d < 2 ? 1.5 : d < 16 ? 1.1 : d < 18 ? 0.5 : 0.62) * (seam < 0.8 ? 0.6 : 1)), 1];
});

// ---- Dust, splashes and rings
export const puff = (i, density) => paint(40, 40, density, (x, y) => { const t = (i + 0.5) / 6; let d = 1e9; for (let k = 0; k < 6; k++) { const a = k * 1.05 + 0.4, r = 5 + 9 * t; d = Math.min(d, Math.hypot(x - 20 - Math.cos(a) * r, y - 20 - Math.sin(a) * r * 0.8) - 7.5 * (1 - t * 0.75)); } return [1, 0.98, 0.93, 0.8 * (1 - t) ** 0.7 * smooth(1, -1.5, d)]; });
export const splat = (i, density) => paint(64, 64, density, (x, y) => { const t = (i + 0.5) / 6, a = Math.atan2(y - 32, x - 32), r = Math.hypot(x - 32, y - 32), k = Math.floor(((a + Math.PI) / TAU) * 12), m = (((a + Math.PI) / TAU) * 12) % 1 - 0.5; const far = (10 + 19 * hash(k, 5)) * (0.45 + 0.55 * Math.sqrt(t)) + 3 * t, drop = Math.hypot(r - far, m * r * 0.52) - 3.4 * (1 - t); return [...mix(hex("#fff0b0"), hex("#ffc83e"), t), smooth(0.6, -0.6, Math.min(drop, i < 2 ? r - 10 + 6 * i : 9))]; });
export const boom = (i, density) => paint(100, 100, density, (x, y) => { const t = (i + 0.7) / 6, r = Math.hypot(x - 50, y - 50), a = Math.atan2(y - 50, x - 50), big = 12 + 36 * Math.sqrt(t); return [1, 1, 0.92, (1 - t) * Math.max(smooth(3.5 * (1 - t) + 1, 0, Math.abs(r - big)), 0.8 * smooth(0.35, 0.1, Math.abs(Math.sin(a * 6))) * smooth(big + 7, big, r) * smooth(big - 12, big - 2, r))]; });
export const steam = (i, density) => paint(44, 160, density, (x, y) => { let a = 0; for (let k = 0; k < 9; k++) { const t = (k + i / 6) / 9, up = 158 - t * 150; const r = 5 + 13 * t, cx = 22 + Math.sin(k * 2.2 + t * 3) * 5 * t; a = Math.max(a, smooth(1, 0.35, Math.hypot((x - cx) / r, (y - up) / (r * 0.95))) * (0.75 - 0.62 * t)); } return [1, 1, 1, a]; });
export const streak = (density) => paint(60, 4, density, (x, y) => [1, 1, 1, 0.55 * smooth(0, 60, x) * smooth(2, 0.6, Math.abs(y - 2))]);
export const crumbs = (i, density) => paint(8, 8, density, (x, y) => { const c = hex(["#ffd667", "#a34a12", "#ffffff", "#f27aa0"][i]); return [...shade(c, 1.1 - 0.05 * y), smooth(0.4, -0.4, Math.hypot(x - 4, (y - 4) * 1.15) - 2.8)]; });
export const shadow = (density) => paint(40, 10, density, (x, y) => [0.1, 0.05, 0.12, 0.34 * smooth(1, 0.3, Math.hypot((x - 20) / 19, (y - 5) / 4.6))]);

// ---- Signs and buttons
export const plate = (w, h, r, [low, high], edge, density, alpha = 1) => paint(w, h, density, (x, y) => {
  const d = boxed(x - w / 2, y - h / 2 + 1, w / 2 - 2, h / 2 - 3, r);
  let c = over(CLEAR, [0.08, 0.04, 0.1], 0.35 * smooth(2.4, -1, boxed(x - w / 2, y - h / 2 - 1, w / 2 - 2, h / 2 - 3, r)));
  c = over(c, hex(edge), alpha * smooth(0.5, -0.5, d));
  const face = mix(hex(high), hex(low), y / h);
  return over(c, d > -3.4 && y < h / 2 ? shade(face, 1.14) : face, alpha * smooth(-1.6, -2.6, d));
});
export const pill = (density) => paint(120, 24, density, (x, y) => [0.13, 0.07, 0.16, 0.62 * smooth(0.5, -0.5, boxed(x - 60, y - 12, 59.5, 11.5, 11.5))]);
export const veil = (density) => paint(16, 16, density, () => [0.12, 0.07, 0.2, 0.5]);
export const pips = (i, density) => paint(10, 10, density, (x, y) => { const d = Math.hypot(x - 5, y - 5); const c = over(CLEAR, hex("#5a3524"), smooth(4.8, 4, d)); return over(c, hex(i ? "#e8432f" : "#f6e3bf"), smooth(3.7, 2.9, d)); });
export const meter = (density) => paint(26, 124, density, (x, y) => {
  const d = boxed(x - 13, y - 62, 11, 60, 10), t = clamp((112 - y) / 100);
  const c = over(over(CLEAR, hex("#4a2a22"), smooth(0.5, -0.5, d)), t > 0.94 ? hex("#ffffff") : t > 0.6 ? mix(hex("#ffcf4a"), hex("#ff5a4a"), (t - 0.6) / 0.34) : mix(hex("#7fd0e8"), hex("#ffcf4a"), t / 0.6), smooth(-2.4, -3.4, d));
  return c;
});
export const pointer = (density) => paint(22, 14, density, (x, y) => { const d = Math.max(Math.abs(y - 7) - (x) * 0.42, x - 14, -(x - 1)) , e = boxed(x - 16, y - 7, 5, 6, 3); return over(over(CLEAR, hex("#4a2a22"), smooth(0.5, -0.5, Math.min(d, e))), hex("#ffffff"), smooth(-1.2, -2, Math.min(d, e))); });
export const hand = (density) => paint(34, 40, density, (x, y) => {
  const finger = segment(x, y, 12, 6, 14, 24) - 4, palm = boxed(x - 18, y - 27, 11, 9, 7), more = Math.min(segment(x, y, 18, 17, 19, 24) - 3.6, segment(x, y, 24, 19, 24, 25) - 3.4, segment(x, y, 5, 23, 11, 29) - 3.4), d = Math.min(finger, palm, more);
  return over(over(CLEAR, hex("#4a2a22"), smooth(1.6, 0.8, d)), shade(hex("#fff4e2"), 1.02 - 0.006 * y), smooth(-0.2, -1, d));
});
// The map at the top: five lands side by side.
export const track = (density) => paint(260, 12, density, (x, y) => {
  const d = boxed(x - 130, y - 6, 129.5, 5.5, 5.5), at = ((x - 6) / 248) * 3000, land = at < 400 ? 0 : at < 1000 ? 1 : at < 1700 ? 2 : at < 2400 ? 3 : 4;
  return over(over(CLEAR, hex("#fff4e2"), smooth(0.5, -0.5, d)), shade(hex(["#7cc957", "#e35c93", "#e8a14f", "#8fcdf0", "#5a4a94"][land]), y < 6 ? 1.1 : 0.94), smooth(-1.2, -2, d));
});

// ---- The name of the game, written in caramel on custard
const STROKES = {
  S: [[[9, 2.6], [6.6, 0.6], [3, 0.4], [0.8, 2.6], [1.6, 5], [5, 6.2], [8.6, 7.6], [9.2, 10.4], [6.8, 12.6], [3, 12.6], [0.6, 10.4]]],
  E: [[[8, 0.6], [1, 0.6], [1, 12.4], [8.2, 12.4]], [[1, 6.4], [6.8, 6.4]]],
  C: [[[9, 3], [7, 0.9], [4, 0.5], [1.4, 2.6], [0.6, 6.5], [1.4, 10.4], [4, 12.5], [7, 12.1], [9, 10]]],
  O: [[[5, 0.4], [8.2, 2], [9.6, 6.5], [8.2, 11], [5, 12.6], [1.8, 11], [0.4, 6.5], [1.8, 2], [5, 0.4]]],
  N: [[[1, 12.6], [1, 0.4], [8.8, 12.6], [8.8, 0.4]]], D: [[[1, 0.6], [1, 12.4], [5, 12.2], [8.6, 9.6], [9.4, 6.5], [8.6, 3.4], [5, 0.8], [1, 0.6]]],
  H: [[[1, 0.4], [1, 12.6]], [[8.8, 0.4], [8.8, 12.6]], [[1, 6.5], [8.8, 6.5]]], L: [[[1, 0.4], [1, 12.4], [8, 12.4]]],
  P: [[[1, 12.6], [1, 0.6], [6, 0.6], [8.8, 2], [8.8, 5.2], [6, 7], [1, 7]]], I: [[[1, 0.4], [1, 12.6]]],
  G: [[[9, 3], [7, 0.9], [4, 0.5], [1.4, 2.6], [0.6, 6.5], [1.4, 10.4], [4, 12.5], [7.4, 12], [9.2, 9.8], [9.2, 7], [6, 7]]],
};
const WIDE = { I: 2, L: 8.4, E: 8.6 };
export const title = (density) => {
  const lines = [];
  for (const [text, size, y0, middle] of [["SECOND", 2.3, 10, 118], ["HELPING", 2.7, 52, 118]]) {
    const wide = [...text].reduce((w, c) => w + (WIDE[c] ?? 10) + 3, -3) * size;
    let x = middle - wide / 2;
    [...text].forEach((c, i) => { const lift = Math.sin(i * 1.9 + size) * 2.2; for (const stroke of STROKES[c]) for (let k = 1; k < stroke.length; k++) lines.push([x + stroke[k - 1][0] * size, y0 + lift + stroke[k - 1][1] * size, x + stroke[k][0] * size, y0 + lift + stroke[k][1] * size]); x += ((WIDE[c] ?? 10) + 3) * size; });
  }
  const far = (x, y) => { let d = 1e9; for (const [a, b, c, e] of lines) if (Math.min(a, c) - 14 < x && Math.max(a, c) + 14 > x && Math.min(b, e) - 14 < y && Math.max(b, e) + 14 > y) d = Math.min(d, segment(x, y, a, b, c, e)); return d; };
  return paint(236, 100, density, (x, y) => {
    const d = far(x, y);
    if (d > 13) return CLEAR;
    let c = over(CLEAR, hex("#4a1f14"), Math.max(smooth(8.6, 7.8, d), 0.4 * smooth(9.5, 7, far(x, y - 3))));
    c = over(c, hex("#fff2d8"), smooth(6.6, 5.8, d));
    const lit = d - far(x + 0.8, y + 1); // which way the stroke turns
    const tone = mix(hex("#ffb52e"), hex("#e8542a"), clamp((y % 46) / 40));
    return over(c, shade(tone, 1 + 0.22 * clamp(-lit, -1, 1)).map((v) => clamp(v + 0.55 * smooth(0.9, 0.2, Math.hypot(d - 1.7, 0) + (lit > -0.4 ? 9 : 0)))), smooth(4.3, 3.6, d));
  });
};
export const shell = (density) => paint(40, 40, density, (x, y) => { const r = Math.hypot(x - 20, y - 20), shine = smooth(0.5, 0.1, Math.abs(Math.atan2(y - 20, x - 20) + 2.2)); return [...mix(hex("#ffa52e"), [1, 1, 1], 0.7 * shine), smooth(19.6, 18.8, r) * (0.16 + 0.75 * smooth(14.5, 19, r))]; });
export const aim = (density) => paint(24, 20, density, (x, y) => { const d = Math.max(Math.abs(x - 12) * 0.83 + (y - 10) * 0.56 - 4.2, 2.6 - y) - 0.6; return over(over(CLEAR, hex("#4a1f14"), smooth(0.6, -0.4, d)), hex("#ffe05a"), smooth(-1.4, -2.2, d)); });
