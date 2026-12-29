// The kettles and kitchen things of Kettle Clash, built from shapes with the renderer of Smolony.
// Kettles look along +x. One unit is one pixel of the game.
import { ball, box, cone, DOWN, dye, noise, paint, placed, render, rod } from "../../smolony/look/render.mjs";

const TAU = Math.PI * 2;
const range = (n) => Array.from({ length: n }, (_, i) => i);
const hex = (text) => [1, 3, 5].map((i) => (parseInt(text.slice(i, i + 2), 16) / 255) ** 2);
const rgb = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- Materials
const plain = (color, gloss = 0, much = 0.12) => { const c = hex(color); return (out, p) => { const k = 1 - much / 2 + much * noise(p[0], p[1], p[2]); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return gloss; }; };
// Enamel in the color of the side: grey here, the game puts the color in.
const enamel = (out) => { out[0] = out[1] = out[2] = 0.7; dye.much = 1; return 0.75; };
const spots = (out, p) => { const u = Math.atan2(p[1], p[0]) * 3.2, v = p[2] * 0.42, k = Math.hypot(u - Math.round(u), v - Math.round(v)); if (k < 0.27) { out[0] = out[1] = out[2] = 0.86; dye.much = 0; return 0.7; } return enamel(out); };
const brass = plain("#dba63c", 0.9), copper = plain("#b8643a", 0.9), steel = plain("#b9c2c9", 0.95), iron = plain("#33363d", 0.6), cream = plain("#f3e7cd", 0.5);
const wood = (out, p) => { const c = hex("#9a663a"), k = 0.75 + 0.5 * noise(p[0] * 0.5, p[1] * 2, p[2] * 2); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return 0.05; };
const pale = (out, p) => { const c = hex("#d3a569"), k = 0.78 + 0.4 * noise(p[0] * 0.25, p[1] * 1.6, p[2] * 1.6); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return 0.06; };
const white = plain("#ffffff", 0.8), black = plain("#17181d", 0.9), red = plain("#c23a35", 0.6), glass = plain("#bfe3ea", 1), blue = plain("#3f6fa8", 0.5);
const checked = (out, p) => { const a = (Math.floor(p[0] / 2.2) + Math.floor(p[1] / 2.2) + Math.floor(p[2] / 2.2)) & 1, c = hex(a ? "#f5efe2" : "#c8443c"); for (let i = 0; i < 3; i++) out[i] = c[i]; return 0; };

// ---- Parts of kettles
// A bent tube through some points: a smooth line between them, in many short pieces.
const curve = (raw, r1, r2, m) => { const at = (i) => raw[clamp(i, 0, raw.length - 1)]; const points = raw.slice(1).flatMap((_, i) => range(4).map((k) => { const t = k / 4; return at(i).map((_, c) => { const [a, b, d, e] = [at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c]]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); }); })).concat([raw.at(-1)]); return tube(points, r1, r2, m); };
const tube = (points, r1, r2, m) => points.slice(1).map((p, i) => { const n = points.length - 1, r = (t) => r1 + (r2 - r1) * t; return rod(points[i], p, r(i / n), r((i + 1) / n), m, { melt: 0.6 }); });
const arc = (r, z, from, to, thick, m, way = "x", n = 5) => curve(range(n + 1).map((i) => { const a = from + ((to - from) * i) / n; return way === "x" ? [Math.cos(a) * r, 0, z + Math.sin(a) * r] : [0, Math.cos(a) * r, z + Math.sin(a) * r]; }), thick, thick, m);
const eyes = (x, y, z, r = 2.3, lid) => [-1, 1].flatMap((s) => [
  ball([x, s * y, z], r, white), ball([x + r * 0.62, s * (y - 0.15), z + 0.1], r * 0.6, black), ball([x + r * 1.08, s * (y + 0.35), z + 0.75], r * 0.17, white),
  ...(lid ? [ball([x - 0.1, s * y, z + 0.95], [r * 1.12, r * 1.12, r * 0.72], lid, { turn: [0, 0, s * 0.35] })] : []),
]);
const feet = (r, m = brass) => [0.65, -0.65, 2.5, -2.5].map((a) => ball([Math.cos(a) * r, Math.sin(a) * r, 1.3], [2.6, 2.1, 1.5], m));
const spout = (from, m, tip = brass, long = 16, up = 0) => [...curve([[6, 0, from], [10, 0, from + 0.6], [13, 0, from + 2.6 + up * 0.5], [long, 0, from + 4 + up]], 3, 1.9, m), cone([long + 0.8, 0, from + 4.2 + up], [2.1, 2.7, 0.9], tip, { turn: [0, Math.PI / 2, 0], round: 0.15 })];
const key = (x, z) => [rod([x, 0, z], [x - 4, 0, z], 0.7, 0.7, brass), ...[-1, 1].map((s) => cone([x - 4.9, s * 2, z], [2.1, 2.1, 0.45], brass, { turn: [0, Math.PI / 2, 0], round: 0.2 }))];

const KETTLES = {
  simmer: () => [ball([0, 0, 9.5], [10.6, 10.6, 8.6], enamel), cone([0, 0, 17.3], [6.2, 5.2, 0.8], brass, { round: 0.3 }), ball([0, 0, 17.4], [5.4, 5.4, 2.2], enamel), ball([0, 0, 20.6], 1.9, wood),
    ...spout(7.4, enamel), ...eyes(7.3, 4.6, 13.2), ...arc(9.4, 15, 0.55, Math.PI - 0.55, 1.15, wood, "y"), ...feet(7)],
  potlid: () => [ball([0, 0, 8], [12, 12, 6.8], enamel), cone([-2, 0, 15], [11.6, 11.2, 0.7], steel, { round: 0.5, turn: [0, -0.2, 0] }), ball([-2.2, 0, 15.6], [10.2, 10.2, 4], steel, { turn: [0, -0.2, 0] }), ball([-3, 0, 21], [2.6, 2.6, 1.7], iron),
    ...spout(5.2, enamel, brass, 17), ...eyes(9.6, 4.6, 10.6, 2.5), ...[-1, 1].flatMap((s) => curve([[-3, s * 11, 9], [-3, s * 15, 10], [3, s * 15, 10], [3, s * 11, 9]], 1.1, 1.1, iron)), ...feet(8, iron)],
  whistler: () => [cone([0, 0, 9.6], [11.2, 5.6, 7.6], enamel, { round: 1.4 }), cone([0, 0, 4.4], [11.9, 11.6, 0.9], brass, { round: 0.4 }), ball([0, 0, 18.6], [5, 5, 2.2], brass), ball([0, 0, 21.6], 1.8, red),
    ...spout(6.5, enamel, red, 17, -1), rod([12.4, 0, 10.5], [12.4, 0, 14.4], 1.1, 0.7, brass), ball([12.4, 0, 15], 1.3, red), ...eyes(6.6, 4, 12.6, 2.3, red),
    ...arc(8.6, 13.4, 0.9, Math.PI - 0.1, 1.2, iron), ...[-1, 1].map((s) => cone([-6.5, s * 8.4, 9], [3.6, 0.3, 4.2], red, { turn: [s * -0.5, -1.2, 0] })), ...feet(8)],
  drizzle: () => [ball([-1, 0, 8.6], [9.2, 9.2, 7.8], enamel), cone([-1, 0, 16.6], [4.6, 3.6, 2.4], enamel, { round: 0.5 }), cone([-1, 0, 19.4], [4.9, 4.5, 0.6], brass, { round: 0.3 }), ball([-1, 0, 20.4], [3.6, 3.6, 1.5], enamel), ball([-1, 0, 22.7], 1.3, brass),
    ...curve([[5, 0, 5], [9.5, 0, 5.8], [11.6, 0, 9], [13, 0, 12], [16, 0, 13], [20.5, 0, 12.4]], 2, 1, brass), ball([20.8, 0, 12.3], 1.3, brass), ...eyes(5.8, 4, 11.8, 2.2, blue), ...curve([[-8, 0, 13.4], [-13, 0, 14.6], [-15, 0, 10], [-12.4, 0, 6], [-9, 0, 5.4]], 1.2, 1, wood), ...feet(6)],
  percolator: () => [cone([0, 0, 9.8], [9.2, 7.6, 8.4], enamel, { round: 0.8 }), ...[4.4, 15.4].map((z) => cone([0, 0, z], [10.1 - z * 0.09, 10 - z * 0.09, 0.65], steel, { round: 0.3 })), cone([0, 0, 19.8], [7.4, 4.4, 1.6], steel, { round: 0.3 }), ball([0, 0, 22.8], [2.6, 2.6, 2.9], glass), cone([0, 0, 21.6], [2.9, 2.7, 0.5], steel),
    ...spout(8.4, steel, steel, 15.4), ...eyes(6.6, 4.2, 14, 2.4), ...curve([[-7, 0, 16], [-13, 0, 16.5], [-13.6, 0, 9], [-12, 0, 5.4]], 1.5, 1.2, iron), ...feet(6.6, iron)],
  earl: () => [ball([0, 0, 9.3], [10.6, 10.6, 8.4], enamel), cone([0, 0, 8], [10.75, 10.85, 0.6], brass), cone([0, 0, 2.2], [6.4, 7.4, 1.3], brass, { round: 0.4 }), ball([0, 0, 16.6], [6, 6, 2.2], enamel),
    cone([-0.6, 0, 18.7], [6.7, 6.7, 0.45], black, { round: 0.3 }), cone([-0.6, 0, 22.4], [4.2, 4.7, 3.4], black, { round: 0.3 }), cone([-0.6, 0, 20.2], [4.5, 4.6, 0.8], cream),
    ...spout(6.8, enamel, brass, 16), ...eyes(7.4, 4.5, 12.6), ...range(14).map((i) => { const a = (i * TAU) / 14, b = ((i + 1) * TAU) / 14; return rod([9.7, 4.5 + Math.cos(a) * 3, 12.7 + Math.sin(a) * 3], [9.7, 4.5 + Math.cos(b) * 3, 12.7 + Math.sin(b) * 3], 0.42, 0.42, brass); }),
    ...curve([[-8, 0, 14], [-13.4, 0, 15], [-14.6, 0, 10], [-11, 0, 6], [-8.8, 0, 6]], 1.2, 1.0, brass)],
  teaspoon: () => [cone([0, 0, 8.4], [8, 9.8, 6.8], spots, { round: 0.9 }), cone([0, 0, 15.8], [9.6, 9.9, 0.7], cream, { round: 0.4 }), cone([0, 0, 16.8], [8.2, 8.2, 0.4], plain("#7a4526", 0.7)), rod([-2, 3, 14], [-6.4, 5.4, 25], 0.8, 0.7, steel), ball([-7, 5.7, 26.6], [2.2, 1.4, 3], steel),
    ...spout(6.4, cream, brass, 15.6), ...eyes(8, 4.4, 11.8, 2.5), ...curve([[-8.4, 0, 13], [-13, 0, 12.6], [-13.4, 0, 7.6], [-8, 0, 5]], 1.3, 1.2, cream), ...feet(5.6)],
  you: () => [ball([0, 0, 9.5], [10.4, 10.4, 8.6], enamel), cone([0, 0, 17.4], [6, 5.8, 1.5], white, { round: 0.3 }), ...range(6).map((i) => ball([Math.cos((i * TAU) / 6) * 4, Math.sin((i * TAU) / 6) * 4, 21], 3.1, white)), ball([0, 0, 22], 4, white),
    ...spout(7.2, enamel), ...eyes(7.4, 4.6, 12.8, 2.5), ...[-1, 1].map((s) => ball([9.8, s * 7, 9.4], [0.9, 1.7, 1.1], plain("#f09a8c", 0.2))), ...key(-9.6, 9.5), ...feet(7)],
};
const LOOKS = Object.keys(KETTLES);
const TURNS = 16;
const facing = (shapes, k, n, scale = 1) => { const a = (k * TAU) / n; return placed(shapes, [0, 0], Math.atan2(Math.sin(a) / DOWN, Math.cos(a)), scale); };

// ---- Kitchen things that stand in the way. Their feet fill `w` by `h` pixels of the screen.
const cocoa = plain("#5b3220", 0.55), foil = plain("#d8dde2", 0.9);
// A bar of chocolate, half in its paper.
const chocolate = (w, h) => { const a = w / 2, b = h / 2 / DOWN, rows = 7, d = b / rows; return [
  box([0, 0, 5], [a - 1.2, b - 1.2, 4], cocoa, { round: 0.7 }), ...range(rows).flatMap((i) => [-1, 1].map((s) => box([(s * (a - 0.6)) / 2, (2 * i + 1 - rows) * d, 10], [a / 2 - 1.9, d - 2.1, 1.4], cocoa, { round: 0.8 }))),
  box([0, b * 0.42, 6.4], [a - 0.5, b * 0.56, 6], red, { round: 0.6 }), box([0, -b * 0.17, 6.2], [a - 0.7, 1.6, 6], foil, { lump: 0.8 }), box([0, b * 0.45, 12.9], [a - 5, b * 0.3, 0.4], cream, { round: 0.3 }), box([0, b * 0.45, 13.4], [a - 8, b * 0.05, 0.3], cocoa, { round: 0.2 })]; };
const sugar = (w, h) => { const n = 3, s = w / n / 2, d = h / n / 2 / DOWN; return range(n).flatMap((i) => range(n).flatMap((j) => range(i === 1 && j === 1 ? 2 : (i + j) % 2 ? 1 : 2).map((k) => box([(i - 1) * 2 * s, (j - 1) * 2 * d, 5.4 + k * 10.4], [s - 0.9, d - 1.1, 4.6], plain("#fbf6ea", 0.15, 0.2), { round: 0.6, turn: [0.05 * (((i * 7 + j * 3 + k) % 5) - 2), 0, 0] })))); };
const pin = (w, h) => { const b = h / 2 / DOWN, r = b * 0.74, turn = [0, Math.PI / 2, 0]; return [cone([0, 0, r], [r, r, w / 2 - 19], pale, { turn, round: 1 }), ...[-1, 1].flatMap((s) => [cone([s * (w / 2 - 17), 0, r], [r * 0.5, r * 0.5, 1.6], brass, { turn }), rod([s * (w / 2 - 16), 0, r], [s * (w / 2 - 5), 0, r], r * 0.34, r * 0.48, red, { melt: 0.5 }), rod([s * (w / 2 - 6), 0, r], [s * (w / 2 - 3.4), 0, r], r * 0.48, r * 0.3, red)])]; };
const jam = (w, h) => { const r = w / 2 - 1.5; return [cone([0, 0, 7], [r, r, 6], h > w ? plain("#d9822b", 0.9) : plain("#9c2340", 0.95), { round: 1.2 }), cone([0, 0, 15.2], [r - 1.5, r - 1.5, 1.4], brass), ball([0, 0, 16], [r + 0.4, r + 0.4, 2.6], checked), cone([0, 0, 14.6], [r + 1.2, r - 0.4, 1], checked)].map((o) => o); };
const jars = (w, h) => [-1, 1].flatMap((s) => placed(jam(w, s > 0 ? w : w + 1), [0, (s * (h / 2 - w * 0.36)) / DOWN], 0, 0.86));
const burner = (w, h) => { const r = w / 2, squash = 1; return [cone([0, 0, 5], [r - 1, r - 1, 4], iron, { round: 1 }), cone([0, 0, 13], [r - 3, r - 2, 5], copper, { round: 1.2 }), cone([0, 0, 18.4], [r - 1.4, r - 1.4, 0.7], copper, { round: 0.5 }), cone([0, 0, 18.9], [r - 4, r - 4, 0.6], plain("#7d2f1c", 0.9)), ...range(7).map((i) => ball([Math.cos(i * 2.4) * Math.sqrt(i / 7) * (r - 6), Math.sin(i * 2.4) * Math.sqrt(i / 7) * (r - 6), 19.6], [2.4, 2.4, 1], plain(i % 2 ? "#e6a23a" : "#d9532f", 0.8))), rod([r - 3, 0, 15], [r + 5, 0, 16], 1.6, 1.4, iron)].map((o) => o); };

// ---- The list of pictures
export const sprites = [];
const add = (name, width, height, density, frames, draw, more = {}) => sprites.push({ name, width, height, density, frames, draw, ...more });
const model = (name, width, height, anchor, frames, shapes, more = {}) => add(name, width, height, more.density ?? 4, frames, (i) => render(shapes(i), { width, height, anchor, density: more.density ?? 4, ...more }), { anchor, ...more });

for (const look of LOOKS) model(`kettle_${look}`, 76, 60, [32, 42], TURNS, (i) => facing(KETTLES[look](), i, TURNS, 1.2), { columns: 8, density: 3 });
for (const look of LOOKS) model(`big_${look}`, 104, 80, [40, 58], 2, (i) => facing(KETTLES[look](), i ? 6.9 : 1.1, 16, 1.75), { density: 4 });
// The lid is held in front, so its picture turns with the kettle.
// Frame 1 of the large ones looks to the left.
model("lid", 72, 68, [36, 44], TURNS, (i) => facing([ball([17, 0, 9], [2.6, 11, 10], enamel), cone([17.4, 0, 9], [11.6, 11.6, 0.6], brass, { turn: [0, Math.PI / 2, 0], round: 0.35 }), ball([20.6, 0, 9], 2, brass)], i, TURNS, 1.2), { columns: 8, density: 3, shadow: 0 });
model("drop", 14, 14, [7, 7 + 5], 1, () => [ball([0, 0, 6.6], 4, enamel)], { shadow: 0 });
const stands = (name, w, h, shapes) => model(name, w + 36, h + 40, [w / 2 + 8, h / 2 + 28], 1, shapes, { density: 3.5, w, h });
stands("chocolate", 28, 90, () => chocolate(28, 90));
stands("sugar", 40, 40, () => sugar(40, 40));
stands("pin", 112, 24, () => pin(112, 24));
stands("jars", 28, 44, () => jars(28, 44));
stands("pot", 40, 40, () => burner(40, 40));

// ---- Painted pictures
const flat = (name, w, h, density, pixel, more = {}) => add(name, w, h, density, more.frames ?? 1, (f) => paint(w, h, density, (x, y) => pixel(x, y, f), 3), more);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
flat("steam", 16, 16, 3, (x, y, f) => {
  const t = (f + 1) / 6, dx = (x - 8) / 8, dy = (y - 8) / 8, r = Math.hypot(dx, dy) + (noise(x * 0.5 + f, y * 0.5, 4) - 0.5) * 0.45, size = 0.4 + 0.5 * t;
  return [1, 0.99, 0.96, (1 - smooth(size * 0.4, size, r)) * 0.8 * (1 - t) ** 0.7 + 0];
}, { frames: 6 });
flat("splash", 24, 24, 3, (x, y, f) => {
  const t = (f + 1) / 5, dx = x - 12, dy = y - 12, a = Math.atan2(dy, dx), r = Math.hypot(dx, dy), k = Math.round((a / TAU) * 8), at = 3 + 8 * t, away = Math.hypot(dx - Math.cos((k * TAU) / 8) * at, dy - Math.sin((k * TAU) / 8) * at);
  return [0.86, 0.95, 1, smooth(0.5, -0.5, away - 2.4 * (1 - t * 0.7)) * (1 - t * 0.5) + (f === 0 && r < 5 ? 0.9 : 0)];
}, { frames: 5 });
flat("star", 12, 12, 4, (x, y) => { const a = Math.atan2(y - 6, x - 6) + TAU / 4, r = Math.hypot(x - 6, y - 6), k = Math.abs(((a / TAU) * 5 + 10.5) % 1 - 0.5) * 2, edge = 5.4 - 2.9 * k; return [...(r > edge - 0.9 ? rgb("#7a4a10") : rgb("#ffd84d")), smooth(0.3, -0.3, r - edge)]; });
// The hot edge: a soft glow that repeats.
flat("hot", 24, 24, 2, (x, y) => { const w = Math.sin(((x + y) / 24) * TAU) * 0.5 + 0.5; return [1, 0.33 + 0.2 * w, 0.1, 0.36 + 0.16 * w]; }, { tile: [24, 24] });
flat("ring", 40, 28, 3, (x, y) => { const d = Math.hypot((x - 20) / 18, (y - 14) / 12), k = 1 - smooth(0.05, 0.1, Math.abs(d - 0.92)); return [1, 1, 1, Math.max(k * 0.9, d < 0.92 ? 0.16 : 0)]; });
// Table tops. Quiet, so that kettles and drops stand out.
const cloth = (x, y) => { const a = x % 40 < 20, b = y % 40 < 20, weave = 0.97 + 0.03 * (((x * 2) | 0) + ((y * 2) | 0) & 1); return [...mix(rgb("#efe6cf"), rgb("#9fb79a"), (a ? 0.42 : 0) + (b ? 0.42 : 0)).map((v) => v * weave), 1]; };
const planks = (x, y) => { const row = Math.floor(y / 24), v = y % 24, off = (x + row * 47) % 120, wrap = Math.min(off, 120 - off); const g = (s) => noise(s * 0.05, v * 0.7, row * 7 + 2), t = smooth(0, 20, wrap), k = 0.86 + 0.2 * (g(off) * t + 0.5 * (1 - t)) + 0.03 * (row % 3); let c = rgb("#d2ab78").map((p) => p * k); if (v < 0.7 || off < 0.7) c = c.map((p) => p * 0.72); return [...c, 1]; };
const tiles = (x, y) => { const u = x % 40, v = y % 40, e = Math.min(u, v, 40 - u, 40 - v), k = 0.97 + 0.05 * noise((x % 80) * 0.12, (y % 80) * 0.12, 3) * smooth(0, 9, Math.min(x % 80, y % 80, 80 - (x % 80), 80 - (y % 80))); const odd = (Math.floor(x / 40) + Math.floor(y / 40)) % 2; if (e < 0.9) return [...rgb("#8b97a0"), 1]; return [...rgb(odd ? "#c3d0d4" : "#d5dfe0").map((p) => p * k * (e < 2 ? 1.05 : 1)), 1]; };
flat("top_1", 40, 40, 2, cloth, { tile: [40, 40] });
flat("top_2", 120, 72, 2, planks, { tile: [120, 72] });
flat("top_3", 80, 80, 2, tiles, { tile: [80, 80] });
flat("table", 96, 16, 3, (x, y) => { const g = noise(Math.min(x, 96 - x) * 0.08, y * 1.1, 5), k = 0.75 + 0.35 * g; return [...rgb("#4a2c20").map((p) => p * k * (y < 0.6 ? 1.3 : y > 15.4 ? 0.6 : 1)), 1]; }, { tile: [96, 16] });
// Buttons and cards.
const card = (w, h, face, edge, line = 2) => (x, y, f = 0) => {
  const R = 7, qx = Math.max(R - x, x - w + R, 0), qy = Math.max(R - y, y - h + R, 0), d = R - Math.hypot(qx, qy), e = Math.min(d, x, y, w - x, h - y);
  const F = rgb(face[f] ?? face[0]), E = rgb(edge[f] ?? edge[0]);
  return [...(e < line ? E : F.map((v) => clamp(v * (1.1 - (0.2 * y) / h)))), smooth(-0.1, 0.4, e)];
};
flat("card", 112, 54, 4, card(112, 54, ["#5a3a2c", "#7a5138"], ["#8a6147", "#ffe08a"], 2.4), { frames: 2 });
flat("slot", 148, 92, 3, card(148, 92, ["#4c3026", "#5f3d2f"], ["#7a5440", "#ffe08a"], 2.4), { frames: 2 });
flat("arena", 92, 60, 3, (x, y, f) => { const [r, g, b, a] = card(92, 60, ["#2b1c17"], [f ? "#ffe08a" : "#7a5440"], f ? 3 : 2)(x, y); const e = Math.min(x, y, 92 - x, 60 - y); return [r, g, b, e > 4 ? 0 : a]; }, { frames: 2 });
flat("button", 112, 42, 4, card(112, 42, ["#6b4634", "#d9702a"], ["#a87a57", "#ffd9a0"]), { frames: 2 });
flat("sheet", 300, 220, 3, card(300, 220, ["#3a251d"], ["#ffe08a"], 2.4));
