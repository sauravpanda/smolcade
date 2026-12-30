// The painted pictures of Underknock: sky, light, water, fire, dust, signs and buttons. Each function
// returns [red, green, blue, alpha] for a point, in pixels of the game.
import { hash, noise } from "../../smolony/look/render.mjs";
import { clamp, lit, mix, rgb, shade, smooth } from "./earth.mjs";

const TAU = Math.PI * 2, CLEAR = [0, 0, 0, 0];
const boxed = (x, y, w, h, r) => { const p = Math.abs(x) - w + r, q = Math.abs(y) - h + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r; };
const line = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
const over = (under, c, a) => { const all = a + under[3] * (1 - a); return all <= 0 ? CLEAR : [...[0, 1, 2].map((i) => (c[i] * a + under[i] * under[3] * (1 - a)) / all), all]; };

// ---- Above the ground: the last light behind hills, 480 by 300. The grass is at the lower edge.
export function sky(x, y) {
  const t = y / 300;
  let c = t < 0.5 ? mix(rgb("#1b2048"), rgb("#5a3f78"), t / 0.5) : t < 0.8 ? mix(rgb("#5a3f78"), rgb("#e07a6a"), (t - 0.5) / 0.3) : mix(rgb("#e07a6a"), rgb("#ffc98a"), (t - 0.8) / 0.2);
  const cell = 13, i = Math.floor(x / cell), j = Math.floor(y / cell), k = hash(i, j, 3);
  if (k > 0.86 && t < 0.6) { const d = Math.hypot(x - (i + 0.2 + 0.6 * hash(i, j, 4)) * cell, y - (j + 0.2 + 0.6 * hash(i, j, 5)) * cell), r = 0.5 + 0.6 * hash(i, j, 6); c = mix(c, [1, 0.96, 0.85], smooth(r + 0.3, r - 0.3, d) * (1 - t / 0.6)); }
  const moon = Math.hypot(x - 356, y - 78);
  c = mix(c, [1, 0.93, 0.76], 0.35 * smooth(80, 16, moon) ** 2);
  if (moon < 19) { const dark = smooth(0.52, 0.62, noise(x * 0.16, y * 0.16, 3)); c = mix(mix([1, 0.95, 0.82], [0.88, 0.8, 0.68], dark * 0.7), c, smooth(17.6, 19, moon)); }
  const cloud = smooth(0.52, 0.75, noise(x * 0.014, y * 0.06, 12) * 0.7 + noise(x * 0.05, y * 0.16, 13) * 0.3) * smooth(60, 130, y) * smooth(270, 200, y);
  c = mix(c, mix(rgb("#f7a58c"), rgb("#87568a"), smooth(150, 100, y)), cloud * 0.55);
  const hill = (base, high, f, seed) => base - high * (noise(x * f, seed) * 0.7 + noise(x * f * 3, seed + 1) * 0.3);
  const far = hill(262, 74, 0.011, 20), mid = hill(280, 58, 0.017, 30), near = hill(296, 34, 0.026, 40);
  if (y > far) c = mix(rgb("#7a4b74"), rgb("#c07a7a"), smooth(far, far + 60, y));
  // Small trees on the ridge of the middle hills.
  const tree = Math.abs(((x + 400) % 11) - 5.5) - 1.6, tall = 5 + 6 * hash(Math.floor((x + 400) / 11), 9);
  if (y > mid || (hash(Math.floor((x + 400) / 11), 7) > 0.45 && y > mid - tall && tree < (y - mid + tall) * 0.24 - 1.4)) c = mix(rgb("#432c54"), rgb("#6e4666"), smooth(mid, mid + 40, y));
  if (y > near) c = mix(rgb("#2c2142"), rgb("#3a2a48"), smooth(near, near + 20, y));
  // A window far away.
  for (const [a, b] of [[92, 262], [96, 262], [211, 268], [416, 259]]) c = mix(c, [1, 0.82, 0.42], smooth(1.5, 0.8, Math.max(Math.abs(x - a), Math.abs(y - b) * 0.8)));
  return [...c, 1];
}
// Grass on a cell of the first row, 38 by 26. The cell begins at x = 4, y = 14.
export function turf(f, x, y) {
  let best = CLEAR;
  const u = x - 4, wild = noise(x * 0.3, 7 + f * 3);
  const edge = 14 + 5 + 2.5 * Math.sin(u * 0.42 + f) + 2 * wild;
  if (u > -1 && u < 31 && y > 12.4 && y < edge) best = [...shade(mix(rgb("#5f8f3c"), rgb("#2f5a34"), smooth(12, edge, y)), 0.85 + 0.3 * noise(x * 1.6, y * 1.2, f)), 1];
  for (let i = 0; i < 26; i++) {
    const a = hash(i, f, 1) * 32 + 3, tall = 4 + 7 * hash(i, f, 2), lean = (hash(i, f, 3) - 0.5) * 5, t = clamp((15 - y) / tall), px = a + lean * t * t, w = 1.15 * (1 - t);
    if (y < 15 && 15 - y < tall && Math.abs(x - px) < w) best = [...shade(mix(rgb("#3f7036"), rgb("#a9cf5c"), t), 0.8 + 0.4 * hash(i, f, 4)), 1];
  }
  if (f % 3 === 1) { const a = 10 + 14 * hash(f, 8), d = Math.hypot(x - a, y - 7.5); if (line(x, y, a, 8, a + 0.8, 14) < 0.45) best = [...rgb("#4f8a3c"), 1]; if (d < 2.4) best = [...(d < 0.9 ? rgb("#ffd257") : rgb(f % 2 ? "#ffe9f0" : "#ff9db1")), 1]; }
  return best;
}

// ---- Light and dark

// Darkness over a square of SQUARE by SQUARE whose corners have these amounts of light, 0 to N - 1 each.
// The picture reaches over its square by two and a half points, and is weaker there. Two or four that
// lie over each other let through exactly as much light as one: what each lets through is raised to
// its share, and the shares add up to 1 at every point.
export const LEVELS = 11, SQUARE = 36, STEP = 6;
export function dark(corners, x, y) {
  // `x`, `y` in pixels from the corner of the square.
  const [a, b, c, d] = corners, u = x / SQUARE, v = y / SQUARE, light = clamp(((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v) / (LEVELS - 1));
  const share = (t) => clamp(Math.min(t, SQUARE - t) / (4 * STEP) + 0.5);
  return [0.025, 0.015, 0.045, 1 - (1 - 0.965 * (1 - light) ** 1.15) ** (share(x) * share(y))];
}
// A soft light. The game gives it its color, so it is magenta here.
export const glow = (x, y) => { const d = Math.hypot(x - 32, y - 32) / 32; return [1, 0, 1, d < 1 ? 0.55 * (1 - d) ** 2 : 0]; };
export const ring = (f, x, y) => { const r = Math.hypot(x - 60, y - 60) / 60, t = (f + 1) / 8, d = Math.abs(r - 0.94), w = 0.045 * (1.3 - t * 0.6); return [1, 0.93, 0.74, (1 - t) ** 0.7 * (smooth(w, 0, d) * 0.9 + (r < 0.94 ? 0.12 * r ** 4 : 0))]; };
// What a knock shows of a find: a spark in the earth.
export const glint = (f, x, y) => { const u = Math.abs(x - 15), v = Math.abs(y - 15), k = [0.35, 0.7, 1, 0.75, 0.45, 0.2][f], r = Math.hypot(u, v); const star = Math.max(0, 1 - (Math.sqrt(u) + Math.sqrt(v)) / 3.5 / k); return [1, 0.95, 0.7, clamp(star * 1.7 + 0.5 * k * (1 - r / 15) ** 2 * (r < 15 ? 1 : 0))]; };

// ---- Things that flow

// Water in a cell, `n` eighths full. `wave` 0 to 3.
export function water(n, wave, x, y) {
  const full = n >= 8, top = full ? -1 : 30 - (n / 8) * 30 + 0.9 * Math.sin((x / 30) * TAU + (wave / 4) * TAU);
  if (y < top) return CLEAR;
  const ripple = Math.sin((x / 30) * TAU * 1 + (y / 30) * TAU + (wave / 4) * TAU) * Math.sin((y / 30) * TAU * 2 - (wave / 4) * TAU);
  let c = mix(rgb("#2f8fb0"), rgb("#1d5c8c"), 0.5 + 0.12 * ripple), a = 0.5;
  if (!full && y < top + (n < 3 ? 1.1 : 1.8)) { c = rgb("#a8dfe6"); a = n < 3 ? 0.4 : 0.75; } else if (ripple > 0.82) { c = rgb("#8fdce6"); a = 0.55; }
  return [...c, a];
}
export function gas(much, f, x, y) {
  const t = (f / 6) * TAU, n = noise(x * 0.14 + 2 * Math.cos(t), y * 0.14 + 2 * Math.sin(t), 3) * 0.6 + noise(x * 0.33 - Math.cos(t), y * 0.33 + Math.sin(t), 9) * 0.4;
  const edge = 1 - smooth(13, 25, Math.hypot(x - 25, y - 25));
  return [...mix(rgb("#8aa53a"), rgb("#e0ee7a"), smooth(0.4, 0.75, n)), edge * (0.25 + 0.55 * smooth(0.3, 0.7, n)) * (much ? 1 : 0.5)];
}
// Fire from a vent, 40 wide and 170 high, and 4 frames of glowing before it.
export function fire(f, x, y) {
  const u = (x - 20) / 13, v = (170 - y) / 170, n = noise(x * 0.16, y * 0.07 + f * 1.9, 3) * 0.6 + noise(x * 0.4, y * 0.16 + f * 3.1, 8) * 0.4;
  const d = Math.abs(u + 0.5 * (n - 0.5) * (1 + v)) + v * 0.55 + (n - 0.5) * 0.9, a = smooth(1.02, 0.7, d) * smooth(0, 0.02, v + 0.02);
  return [...mix(rgb("#ff4a14"), mix(rgb("#ffb02e"), rgb("#fff6c8"), smooth(0.45, 0.1, d)), smooth(0.95, 0.5, d)), a * (1 - 0.35 * v)];
}
export const warn = (f, x, y) => { const d = Math.hypot((x - 20) / 19, (y - 22) / 20), n = noise(x * 0.25, y * 0.2 + f, 4); return [1, 0.45 + 0.35 * n, 0.12, clamp(1 - d) ** 1.4 * (0.4 + 0.2 * f) * (0.7 + 0.6 * n) * (y < 26 ? 1 : 0.4)]; };

// ---- Small bits: ten kinds, four frames each, 12 by 12. Crumbs of the five layers, then dust, spark,
// flame, drop and smoke.
export function bit(kind, f, x, y) {
  const u = x - 6, v = y - 6, r = Math.hypot(u, v), a = Math.atan2(v, u);
  if (kind < 5) {
    const size = 3.7 - f * 0.65, edge = size * (0.8 + 0.25 * noise(Math.cos(a) * 1.7 + 5 + f, Math.sin(a) * 1.7 + 5, kind)), c = lit(kind, 40 + x * 2 + f * 20, 30 + y * 2);
    return r < edge ? [...shade(mix(c, rgb(["#a26c3f", "#e9e0c4", "#4f908b", "#7b4f88", "#75585a"][kind]), 0.55), 1.15 - 0.22 * (u + v) / size), 1] : r < edge + 0.6 ? [0.05, 0.03, 0.05, 0.6] : CLEAR;
  }
  const t = f / 4;
  if (kind === 5) return [0.86, 0.77, 0.64, 0.5 * (1 - t) * smooth(3 + 2.6 * t, 0, r + 1.6 * (noise(x * 0.6 + f, y * 0.6, 2) - 0.5))];
  if (kind === 6) return [1, 0.92, 0.55, clamp((1 - (Math.sqrt(Math.abs(u)) + Math.sqrt(Math.abs(v))) / (2.3 - 1.2 * t)) * 2)];
  if (kind === 7) return [...mix(rgb("#ffef9a"), rgb("#ff5a1c"), t + r * 0.1), smooth(4 - 2.4 * t, 1 - t, r)];
  if (kind === 8) return [0.68, 0.92, 1, 0.85 * smooth(2.2 - t * 1.2, 1.4 - t * 1.2, r)];
  return [0.93, 0.9, 0.95, 0.42 * (1 - t) * smooth(2.4 + 3 * t, 0.5, r)];
}
// Cracks over a cell that is being dug, four steps.
export function cracks(f, x, y) {
  let d = 9;
  for (let i = 0; i < 7; i++) {
    let px = 15, py = 15, a = (i / 7) * TAU + hash(i, 5) * 0.8;
    const steps = Math.ceil((f + 1) * 1.25);
    for (let k = 0; k < steps; k++) { a += (hash(i, k, 7) - 0.5) * 1.3; const qx = px + Math.cos(a) * 4.4, qy = py + Math.sin(a) * 4.4; d = Math.min(d, line(x, y, px, py, qx, qy) + k * 0.12); px = qx; py = qy; }
  }
  return [0.04, 0.02, 0.04, 0.85 * smooth(1.1 + 0.18 * f, 0.4, d)];
}

// ---- The screen: bars, cards, buttons, signs

const plate = (x, y, w, h, r, c, edge, thick = 1.6) => {
  const d = boxed(x - w / 2, y - h / 2, w / 2 - 0.4, h / 2 - 0.4, r);
  if (d > 0) return CLEAR;
  const face = shade(c, 1.12 - (0.26 * y) / h + 0.03 * (noise(x * 0.5, y * 3, 2) - 0.5));
  return [...(d > -thick ? mix(shade(edge, 1.2 - (0.5 * y) / h), face, smooth(-thick + 0.5, -thick, d)) : face), smooth(0, -0.6, d)];
};
// The frame of the air bar, 220 by 22, a glass tube in brass. Frame 0 is what is behind the air, 1 in front.
export function tube(f, x, y) {
  const d = boxed(x - 110, y - 11, 109, 10, 9), inner = boxed(x - 110, y - 11, 102, 6, 6);
  if (f === 0) return inner < 0 ? [0.06, 0.05, 0.1, 0.92] : CLEAR;
  if (d > 0) return CLEAR;
  if (inner > 0) { const k = smooth(0, 1.2, inner) * 0.6 + 0.5; return [...shade(mix(rgb("#e0ac4a"), rgb("#7a4f22"), smooth(2, 21, y)), k + 0.35 * smooth(4, 1.5, y)), smooth(0, -0.7, d)]; }
  return y < 9 ? [1, 1, 1, 0.26 * smooth(9, 6, y)] : [0, 0, 0, 0.14 * smooth(12, 17, y)];
}
// The air itself. It is stretched to its length.
export const air = (f, x, y) => { const c = rgb(["#69dff2", "#ffb84a", "#ff5a4a"][f]); return [...shade(c, 1.15 - 0.05 * y), 1]; };
export const mark = (x, y) => { const d = Math.max(Math.abs(x - 6) - 1.1, Math.abs(y - 16) - 11); if (d < 0) return [1, 1, 1, 1]; const roof = Math.max(Math.abs(x - 6) * 0.95 - (y - 0.4), y - 6.4); if (roof < 0) return [1, 1, 1, 1]; return Math.min(d, roof) < 1.1 ? [0.08, 0.05, 0.1, 0.85] : CLEAR; };
export const card = (f, x, y) => plate(x, y, 164, 58, 7, rgb(["#4a3044", "#7b4a52", "#33263a", "#5b8a4c"][f]), rgb(["#8a6170", "#ffd88a", "#51405a", "#e6ffb0"][f]), f === 1 ? 2.2 : 1.4);
export const button = (f, x, y) => plate(x, y, 200, 46, 12, rgb(f ? "#ffc65a" : "#f0932e"), rgb("#ffe9b0"), 2);
export const sheet = (x, y) => { const p = plate(x, y, 352, 330, 14, rgb("#2a1c30"), rgb("#8a6170"), 2.2); return [p[0], p[1], p[2], p[3] * 0.97]; };
export const strip = (x, y) => { const k = Math.min(1, x / 40, (300 - x) / 40), v = smooth(0, 5, y) * smooth(26, 21, y); return [0.05, 0.03, 0.07, 0.72 * smooth(0, 1, k) * v]; };
export const coin = (x, y) => { const d = Math.hypot(x - 8, y - 8); if (d > 7.4) return CLEAR; const c = d > 5.6 ? rgb("#b8741e") : mix(rgb("#ffe27a"), rgb("#f0a92c"), smooth(3, 13, x * 0.4 + y * 0.7)); const k = Math.min(boxed(x - 8, y - 8, 1, 3.6, 0.6)); return [...(k < 0 ? rgb("#b8741e") : c), smooth(7.4, 6.9, d)]; };
// The pale ring of the stick that is wherever the thumb is, and its knob.
export const stick = (f, x, y) => { const d = Math.hypot(x - 40, y - 40); return f ? [1, 1, 1, d < 15 ? 0.4 * smooth(15, 13.5, d) : 0] : [1, 1, 1, 0.28 * smooth(1.8, 0.8, Math.abs(d - 36)) + (d < 36 ? 0.06 : 0)]; };
export const arrow = (x, y) => { const d = Math.max(boxed(x - 20, y - 12, 6, 12, 2)), t = Math.max(Math.abs(x - 20) - (42 - y) * 0.85, 20 - y), k = Math.min(d, t); return k < -1.6 ? [...mix(rgb("#fff0b8"), rgb("#ffb93c"), smooth(4, 40, y)), 1] : k < 0.6 ? [0.23, 0.11, 0.08, 1] : CLEAR; };
// Red around the screen when the air is gone, 180 by 240.
export const alarm = (x, y) => { const d = Math.min(x, 180 - x, y * 0.9, (240 - y) * 0.9); return [0.75, 0.05, 0.06, 0.5 * smooth(30, 0, d) ** 1.6]; };
export const slot = (f, x, y) => { const p = plate(x, y, 20, 20, 5, rgb(f ? "#5a3d58" : "#241a2c"), rgb("#7c5c78"), 1); return [p[0], p[1], p[2], p[3] * (f ? 0.95 : 0.6)]; };
