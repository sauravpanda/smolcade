// The flat pictures of Wickwork: ground, belts, signs, buttons and bars. Each function gives
// [red, green, blue, alpha] for a point, in pixels of the game.
import { hash, noise, paint } from "../../smolony/look/render.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
const shade = (c, k) => c.map((v) => clamp(v * k));
const CLEAR = [0, 0, 0, 0];
// Lays `c` with strength `a` over what is there.
const over = (under, c, a) => { const all = a + under[3] * (1 - a); return all <= 0 ? CLEAR : [...[0, 1, 2].map((i) => (c[i] * a + under[i] * under[3] * (1 - a)) / all), all]; };
// How far a point is from a box with round corners: below 0 inside.
const boxed = (x, y, w, h, r) => { const p = Math.abs(x) - w + r, q = Math.abs(y) - h + r; return Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - r; };
const segment = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };

// ---- The bay: 480 by 320, with the shore at x = 416

const SHORE = 416;
export function ground(density, lawn) {
  const grass = (x, y) => { const u = Math.floor(x * density) % lawn.width, v = Math.floor(y * density) % lawn.height, i = (v * lawn.width + u) * 4; return [lawn.bytes[i] / 255, lawn.bytes[i + 1] / 255, lawn.bytes[i + 2] / 255]; };
  return paint(480, 320, density, (x, y) => {
    const edge = SHORE - 3 + 5 * (noise(y * 0.045, 3.3) - 0.5) * 2 + 1.6 * (noise(y * 0.2, 9.1) - 0.5), d = x - edge;
    // A calm, slightly cool meadow. A faint chessboard shows the tiles.
    let c = shade(mix(grass(x, y), rgb("#6d8f5a"), 0.5), 0.94);
    const odd = (Math.floor(x / 32) + Math.floor(y / 32)) % 2;
    c = shade(c, (odd ? 1.045 : 0.965) * (0.95 + 0.1 * noise(x * 0.013, y * 0.013, 4)));
    const sand = shade(rgb("#dcc592"), 0.93 + 0.1 * noise(x * 0.9, y * 0.9, 2) + 0.05 * noise(x * 3, y * 3, 5));
    c = mix(c, sand, smooth(-15, -9, d + 5 * (noise(x * 0.35, y * 0.35, 8) - 0.5)));
    c = mix(c, shade(sand, 0.76), smooth(-4, -1.5, d) * 0.8);
    if (d > -1) {
      const deep = smooth(0, 60, d + 10 * (noise(x * 0.04, y * 0.06, 6) - 0.5));
      let sea = mix(rgb("#5fb3b5"), rgb("#1f5f80"), deep);
      const wave = Math.sin(y * 0.55 + 3 * noise(x * 0.06, y * 0.05, 1) * 6.28 + x * 0.12);
      sea = shade(sea, 1 + 0.05 * wave + 0.07 * (noise(x * 0.14, y * 0.4, 12) - 0.5));
      c = mix(c, sea, smooth(-1, 1.5, d));
      const foam = Math.abs(d - 3 - 3 * noise(y * 0.16, 17)) < 0.9 + 0.9 * noise(y * 0.7, 4) ? 0.75 : 0;
      c = mix(c, rgb("#f3fbf4"), foam * smooth(-0.5, 0.8, d));
    }
    return [...c, 1];
  });
}

// Bare earth under the stones of a field. Neighbours flow into each other.
const SOIL = { wax: "#8a6a3a", sand: "#cdb27c", ore: "#6b5a4a" };
export const soil = (kind, i, w, h, density) => paint(w, h, density, (x, y) => {
  const u = x - w / 2, v = y - h / 2, d = boxed(u, v, 19, 19, 9) + 7 * (noise(x * 0.17 + i * 9, y * 0.17, 40 + i) - 0.5) + 3 * (noise(x * 0.8, y * 0.6, 50 + i) - 0.5);
  const c = shade(rgb(SOIL[kind]), 0.82 + 0.2 * noise(x * 0.35, y * 0.4, 60 + i) + 0.16 * noise(x * 1.6, y * 1.8, 61));
  return [...c, 0.94 * smooth(1.5, -2.5, d)];
});

// ---- Belts. `dir` is 1 right, 2 down, 3 left, 4 up; `mask` which sides feed it: 1 from
// behind, 2 from the left hand side of it, 4 from the right; `step` 0 to 7 moves the slats.

const HALF = 10.5, RAIL = 2.4, SLAT = 8;
const RUBBER = rgb("#3f4552"), RUBBER2 = rgb("#535b6b"), METAL = rgb("#c08a45");
// Where a point is on a way from one side to the front, which is at +x: how far along, how far aside.
function along(u, v, from) {
  if (from === 1) return [u + 16, v];
  const s = from === 2 ? -1 : 1, x = u - 16, y = (v - s * 16) * s; // around the corner at the front
  // Points before the corner's quarter circle belong to other ways.
  const angle = Math.atan2(-x, -y); // 0 at the front end, a quarter turn at the side
  if (angle < -0.02 || angle > Math.PI / 2 + 0.02) return null;
  return [(1 - angle / (Math.PI / 2)) * 32, Math.hypot(x, y) - 16];
}
function belt(u, v, mask, step, flat) {
  let best = null;
  for (const from of [1, 2, 4]) {
    if (!(mask & from)) continue;
    const at = along(u, v, from);
    if (at && (!best || Math.abs(at[1]) < Math.abs(best[1]) - (from === 1 ? 0 : 0.01))) best = at;
  }
  if (!best) return null;
  return [best[0], best[1], flat];
}
function beltColor([s, aside], step, light) {
  const far = Math.abs(aside);
  if (far > HALF + RAIL) return far < HALF + RAIL + 2.6 ? [0.05, 0.07, 0.05, 0.4 * (1 - (far - HALF - RAIL) / 2.6)] : CLEAR;
  if (far > HALF) {
    const t = (far - HALF) / RAIL, bright = 0.72 + 0.42 * Math.sin(t * Math.PI) * (aside * light > 0 ? 0.6 : 1.1);
    return [...shade(METAL, bright), 1];
  }
  // Slats with a small arrow head, so that the way it goes is clear when it stands still.
  const t = ((((s - step) % SLAT) + SLAT) % SLAT) / SLAT, bend = ((((s + far * 0.55 - step) % (SLAT * 2)) + SLAT * 2) % (SLAT * 2)) / (SLAT * 2);
  let c = mix(RUBBER, RUBBER2, smooth(0.05, 0.3, t) - smooth(0.7, 0.98, t));
  if (bend < 0.16 && far < 6) c = mix(c, rgb("#e7c47c"), 0.62);
  return [...shade(c, 1 - 0.4 * smooth(HALF - 3, HALF, far)), 1];
}
const turned = (x, y, dir) => (dir === 1 ? [x, y] : dir === 2 ? [y, -x] : dir === 3 ? [-x, -y] : [-y, x]);
export const belts = (frame, density) => {
  const step = frame % 8, shape = Math.floor(frame / 8), mask = (shape % 7) + 1, dir = Math.floor(shape / 7) + 1;
  return paint(32, 32, density, (x, y) => {
    const [u, v] = turned(x - 16, y - 16, dir);
    // Where ways meet, the surface wins over a rail.
    let best = null;
    for (const from of [1, 2, 4]) if (mask & from) {
      const at = along(u, v, from);
      if (at && (!best || Math.abs(at[1]) < Math.abs(best[1]))) best = at;
    }
    return best ? beltColor(best, step, 1) : CLEAR;
  }, 3);
};
// The upper belt of a crossing, a low arch. It goes right in frames 0 to 7, left in 8 to 15.
export const bridge = (frame, density) => paint(32, 44, density, (x, y) => {
  const lift = 5 * Math.max(0, 1 - Math.abs(x - 16) / 16), v = y - 22 + lift, left = frame >= 8;
  const shadow = Math.abs(x - 16) < 15 && y - 22 > 8 && y - 22 < 17 ? 0.5 * smooth(17, 10, y - 22) : 0;
  const at = left ? [16 - x + 16, -v] : [x, v];
  const c = beltColor(at, frame % 8, 1), side = v > HALF + RAIL && v < HALF + RAIL + lift * 0.9;
  if (side) return [...shade(rgb("#7c5529"), 0.9 - 0.05 * (v - HALF)), 1];
  if (c[3] === 1) return [...shade(c, 1 + lift * 0.022), 1];
  return [0.04, 0.05, 0.06, Math.max(shadow, 0)];
}, 3);

// The arrow on the side where a machine puts out.
export const chute = (frame, density) => paint(40, 40, density, (x, y) => {
  const [u, v] = turned(x - 20, y - 20, frame + 1);
  // A triangle that points to +x, with its tip at the edge of the tile.
  const d = (tip, wide) => Math.max((Math.abs(v) - (tip - u) * (wide / 7.4)) * 0.76, tip - 7.4 - u);
  const a = d(17.4, 6.4);
  if (a < -1.3) return [...mix(rgb("#ffe08a"), rgb("#f2a62e"), clamp((y - 12) / 18)), 1];
  if (a < 0.4) return [...rgb("#5a3412"), 1];
  return [0, 0, 0, 0.3 * smooth(2, 0.4, a)];
}, 3);

// ---- Signs

export const bubble = (frame, density) => paint(26, 28, density, (x, y) => {
  const u = x - 13, v = y - 11.5, tail = Math.max(Math.abs(u + 3) * 1.1 - (26 - y) * 0.62, 18 - y), d = Math.min(boxed(u, v, 10.5, 9.5, 5), tail > 0 ? 9 : -0.9);
  const fill = [rgb("#fff8e6"), rgb("#ffbf47"), rgb("#f0705a"), rgb("#fff8e6")][frame];
  if (d > 1.1) return [0, 0, 0, 0.3 * smooth(3, 1, d)];
  if (d > -0.5) return [...rgb("#2b2018"), 1];
  let c = shade(fill, 1.03 - 0.012 * y);
  if (frame === 1) { // a way that is shut
    const bar = boxed(u, v, 6.6, 2.1, 1), post = boxed(Math.abs(u) - 5, v + 0.4, 1, 5.4, 0.6);
    if (Math.min(bar, post) < 0) c = bar < 0 && Math.sin((u + v) * 1.5) > 0.1 ? rgb("#fff8e6") : rgb("#5a2413");
  }
  if (frame === 2) { const cross = Math.min(segment(u, v, 5, -7, 9, -3), segment(u, v, 9, -7, 5, -3)); if (cross < 1.1) c = rgb("#fff8e6"); }
  if (frame === 3) for (const k of [-4.6, 0, 4.6]) if (Math.hypot(u - k, v) < 1.7) c = rgb("#6b5a48");
  return [...c, 1];
}, 3);

export const pips = (frame, density) => paint(32, 32, density, (x, y) => {
  const n = frame + 1;
  let best = CLEAR;
  for (let i = 0; i < n; i++) {
    const u = x - 6 - i * 7, v = y - 26.5, a = Math.atan2(u, -v), r = Math.hypot(u, v), k = (((a / 6.2832) * 5 + 50.5) % 1) - 0.5, edge = 4.1 - 4.2 * Math.abs(k);
    if (r < edge) return [...mix(rgb("#fff2a8"), rgb("#ffc23a"), smooth(-3, 3, v)), 1];
    if (r < edge + 1.2) best = [...rgb("#40260d"), 1];
  }
  return best;
}, 3);

export const ring = (frame, density) => paint(40, 40, density, (x, y) => {
  const d = Math.abs(boxed(x - 20, y - 20, 17, 17, 5)), c = rgb(frame ? "#ff6a50" : "#fff0a0");
  if (d < 1.5) return [...c, 1];
  if (boxed(x - 20, y - 20, 17, 17, 5) < 0) return over([0.1, 0.08, 0.02, 0.45 * smooth(3, 1.5, d)], c, 0.2);
  return [0.1, 0.08, 0.02, 0.45 * smooth(3, 1.5, d)];
});

// A hand with one finger out. The tip is at 6, 5.
export const hand = (density) => paint(30, 34, density, (x, y) => {
  const d = Math.min(segment(x, y, 7, 6, 11, 18) - 3, segment(x, y, 14, 14, 16, 20) - 2.9, segment(x, y, 19.4, 15, 20.6, 21) - 2.7, segment(x, y, 24, 17.4, 24, 22) - 2.4, segment(x, y, 5, 19, 11, 25) - 2.6, boxed(x - 17, y - 24, 8.6, 6.2, 5));
  if (d < -0.9) return [...shade(rgb("#fff6e2"), 1.02 - 0.008 * y), 1];
  if (d < 0.7) return [...rgb("#33261a"), 1];
  return [0, 0, 0, 0.35 * smooth(3.4, 0.7, d)];
}, 3);

const halo = (x, y, r, color, much) => { const d = Math.hypot(x, y) / r; return d < 1 ? [...color, much * (1 - d) ** 2] : CLEAR; };
export const lampHalo = (w, h, cx, cy, k, density) => paint(w, h, density, (x, y) => halo(x - cx, y - cy, 15 * k, rgb("#ffd97a"), 0.8));

export const beam = (frame, density) => paint(260, 130, density, (x, y) => {
  // Two beams that turn around the lamp, seen from the side.
  const u = x - 130, v = (y - 65) / 0.45, a = Math.atan2(v, u), r = Math.hypot(u, v), turn = (frame / 16) * Math.PI;
  let d = Math.abs((((a - turn) % Math.PI) + Math.PI * 1.5) % Math.PI - Math.PI / 2);
  const light = smooth(0.2, 0.02, d) * (1 - clamp(r / 130)) ** 1.1 * 0.62, core = (1 - clamp(Math.hypot(u, y - 65) / 26)) ** 2;
  return [1, 0.94, 0.68, clamp(light + core)];
}, 1);

export const wave = (frame, density) => paint(26, 8, density, (x, y) => {
  const k = Math.sin(((frame + 0.5) / 8) * Math.PI), u = (x - 13) / 11, d = Math.abs(y - 4 - 1.4 * Math.cos(u * 6)) - 0.75 * (1 - u * u);
  return Math.abs(u) < 1 && d < 0.3 ? [0.93, 0.99, 1, 0.55 * k * smooth(0.3, -0.2, d)] : CLEAR;
}, 3);

// Smoke over the chimney of a working kiln: `t` goes round once from 0 to 1.
export const smoke = (w, h, cx, cy, t, density) => paint(w, h, density, (x, y) => {
  let c = CLEAR;
  for (let i = 0; i < 3; i++) {
    const k = (t + i / 3) % 1, px = cx + 5 * k + Math.sin(k * 5 + i) * 1.2, py = cy - 15 * k, r = 1.8 + 3.6 * k, d = Math.hypot(x - px, y - py) / r;
    if (d < 1) c = over(c, shade(rgb("#e9e6e0"), 1 - 0.25 * smooth(-0.6, 1, (y - py) / r)), 0.75 * (1 - k) * smooth(1, 0.5, d));
  }
  return c;
});

// ---- Bars and buttons: blue enamel with a brass edge

const enamel = (x, y, base) => shade(rgb(base), 0.97 + 0.08 * noise(x * 0.05, y * 0.09, 21) + 0.03 * (noise(x * 1.7, y * 1.7, 3) - 0.5));
const BRASS = "#c9963f";
export const top = (density) => paint(480, 66, density, (x, y) => {
  if (y > 63.4) return [...shade(rgb(BRASS), 1.15 - 0.22 * (y - 63.4)), 1];
  let c = shade(enamel(x, y, "#22324d"), 1.12 - 0.004 * y);
  if (y > 43) c = shade(enamel(x, y, "#16223a"), 1);
  if (Math.abs(y - 43) < 0.6) c = rgb("#0c1322");
  return [...c, 1];
});
export const bottom = (density) => paint(480, 62, density, (x, y) => {
  if (y < 2.4) return [...shade(rgb(BRASS), 1.2 - 0.18 * y), 1];
  return [...shade(enamel(x, y, "#16223a"), 1.05 - 0.003 * y), 1];
});
export const button = (frame, density) => paint(80, 62, density, (x, y) => {
  const u = x - 40, v = y - 32, d = boxed(u, v, 37, 27, 6);
  const [face, edge] = [["#2f5a78", BRASS], ["#c27a2c", "#ffe29a"], ["#2a3345", "#4d5568"]][frame];
  if (d > 0) return [0, 0, 0, 0.35 * smooth(2.2, 0, d)];
  if (d > -1.8) return [...shade(rgb(edge), 1.1 - 0.008 * y), 1];
  return [...shade(enamel(x, y, face), (1.18 - 0.0065 * y) * (d > -3 ? 0.88 : 1)), 1];
});
export const panel = (density) => paint(400, 236, density, (x, y) => {
  const d = boxed(x - 200, y - 118, 192, 110, 14);
  if (d > 0) return [0, 0, 0, 0.45 * smooth(8, 0, d)];
  if (d > -2.6) return [...shade(rgb(BRASS), 1.25 - 0.002 * y), 1];
  if (d > -5 && d < -4) return [...rgb("#7c6335"), 1];
  return [...shade(enamel(x, y, "#1b2a45"), 1.15 - 0.0016 * y), 0.96];
});

export const coin = (density) => paint(24, 24, density, (x, y) => {
  const u = x - 12, v = y - 12, r = Math.hypot(u, v), light = 1 + 0.02 * (-u - v);
  if (r > 10) return CLEAR;
  if (r > 9) return [...rgb("#6b4310"), 1];
  if (r > 6.8) return [...shade(rgb("#f7c548"), light), 1];
  // A small flame on the coin.
  const flame = Math.hypot(u * (1.6 + 0.16 * (3 - v)), v - 1.2) < 3.9 && v > -5.4;
  return [...shade(rgb(flame ? "#fff0b0" : "#dd9c2a"), light), 1];
}, 3);

// Signs for buttons, 34 by 34: 5 remove, 6 turn, 7 faster, 8 done, 9 lock. 0 to 4 are machines.
export const sign = (i, density) => paint(34, 34, density, (x, y) => {
  const u = x - 17, v = y - 17, r = Math.hypot(u, v), a = Math.atan2(v, u);
  const d = {
    5: () => Math.min(segment(u, v, -7, -7, 7, 7), segment(u, v, 7, -7, -7, 7)) - 2.4,
    6: () => Math.min(a > -0.5 && a < 0.45 ? 9 : Math.abs(r - 8.5) - 1.9, Math.max(Math.abs(u - 8) - (v + 6) * 0.9 - 0, v - 1.5, -6 - v) * 0.75),
    7: () => Math.min(...[-6, 1.5].map((k) => Math.min(segment(u, v, -7, k + 6, 0, k - 1), segment(u, v, 7, k + 6, 0, k - 1)) - 2)),
    8: () => Math.min(segment(u, v, -8, 0, -2.5, 6), segment(u, v, -2.5, 6, 8, -7)) - 2.4,
    9: () => Math.min(boxed(u, v - 4, 8, 6.4, 2), v < 0 ? Math.abs(Math.hypot(u, v + 2) - 5.4) - 1.5 : 9),
  }[i]();
  const c = rgb({ 5: "#ff8a70", 6: "#ffe08a", 7: "#a8e08a", 8: "#fff4d6", 9: "#8b93a6" }[i]);
  if (d < 0) return [...shade(c, 1.05 - 0.01 * v), 1];
  if (d < 1.3) return [...rgb("#141b2b"), 0.9];
  return CLEAR;
}, 3);
export { hash };
