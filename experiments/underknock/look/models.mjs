// Everything solid in Underknock, built from shapes and drawn with the renderer of Smolony, and the
// list of all pictures. Here x points right, y towards you and z up. One unit is one pixel of the game.
import { ball, box, cone, dye, noise, paint, placed, render, rod } from "../../smolony/look/render.mjs";
import * as E from "./earth.mjs";
import * as F from "./flat.mjs";

const TAU = Math.PI * 2, range = (n) => Array.from({ length: n }, (_, i) => i);
const hex = (text) => [1, 3, 5].map((i) => (parseInt(text.slice(i, i + 2), 16) / 255) ** 2);

// ---- Materials
const plain = (color, gloss = 0, much = 0.14) => { const c = hex(color); return (out, p) => { const k = 1 - much / 2 + much * noise(p[0], p[1], p[2]); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return gloss; }; };
const enamel = (out, p) => { const k = 0.66 + 0.08 * noise(p[0], p[1], p[2]); out[0] = out[1] = out[2] = k; dye.much = 1; return 0.6; };
const cloth = (out, p) => { const k = 0.55 + 0.12 * noise(p[0] * 2, p[1] * 2, p[2] * 2); out[0] = out[1] = out[2] = k; dye.much = 1; return 0; };
const shine = (color) => { const c = hex(color); return (out) => { for (let i = 0; i < 3; i++) out[i] = c[i]; return -1; }; };
const brass = plain("#dfa640", 0.9), copper = plain("#c06a3c", 0.8), steel = plain("#b4bec8", 0.95), iron = plain("#474a55", 0.6), dark = plain("#1b1a22", 0.7), cream = plain("#f4ead2", 0.4), white = plain("#ffffff", 0.7), skin = plain("#eeb48c", 0.1, 0.06), red = plain("#c8483c", 0.5), bone = plain("#efe5c8", 0.25), chalk = plain("#ddd2b4", 0.05, 0.3), glass = plain("#9fd8e2", 1), wood = (out, p) => { const c = hex("#8d5f3a"), k = 0.72 + 0.55 * noise(p[0] * 0.5, p[1] * 2, p[2] * 0.7); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return 0.04; };
const rock = (a, b, f = 0.35) => { const A = hex(a), B = hex(b); return (out, p, n, w) => { const t = noise(w[0] * f, w[1] * f, w[2] * f) * 0.6 + noise(w[0] * f * 3, w[1] * f * 3, w[2] * f * 3) * 0.4; for (let i = 0; i < 3; i++) out[i] = A[i] + (B[i] - A[i]) * t; return 0.05; }; };
// The drill: steel with a groove that winds around it. `turn` from 0 to 1.
const drill = (turn, half) => (out, p) => { const a = Math.atan2(p[1], p[0]) / TAU, s = (((a + p[2] / (half * 0.95) + turn) % 1) + 1) % 1, c = hex(s < 0.36 ? "#5a6270" : "#d5dde4"); for (let i = 0; i < 3; i++) out[i] = c[i]; return 0.95; };

// Turns a model so that it is seen from the front, not from above, and lifts it off the ground.
const FRONT = (42 * Math.PI) / 180, UP = [0, Math.cos(FRONT) * 60, Math.sin(FRONT) * 60];
const front = (shapes) => placed(shapes, UP, [0, 0, FRONT]);
const tilt = (shapes, angle, at = [0, 0, 0], scale = 1) => placed(shapes, at, [0, angle, 0], scale); // leans to the right
const tube = (points, r1, r2, m) => points.slice(1).map((p, i) => { const n = points.length - 1; return rod(points[i], p, r1 + ((r2 - r1) * i) / n, r1 + ((r2 - r1) * (i + 1)) / n, m, { melt: 0.5 }); });
const hoop = (r, thick, m, at = [0, 0, 0], n = 16, from = 0, to = TAU) => tube(range(n + 1).map((i) => { const a = from + ((to - from) * i) / n; return [at[0] + Math.cos(a) * r, at[1], at[2] + Math.sin(a) * r]; }), thick, thick, m);

// ---- The pod: an acorn of enamel and brass, with somebody inside. `s` is 1 or -1 for the side it looks to.
const head = (s, r, y, wide = 1) => [ball([0, y, 0], [r, r * 0.8, r], skin), ball([0, y - 0.8, r * 0.5], [r * 1.1, r * 0.95, r * 0.72], plain("#6b3f2a", 0.2)), ball([s * r * 0.2, y + r * 0.2, r * 1.0], [r * 0.32, r * 0.32, r * 0.3], shine("#ffe9a0")),
  ...[-1, 1].map((k) => ball([s * r * 0.24 + k * r * 0.36, y + r * 0.76, -r * 0.12], [r * 0.12, r * 0.1, r * 0.17 * wide], dark)), ball([s * r * 0.36, y + r * 0.84, -r * 0.34], r * 0.13, plain("#e0906c"))];
const body = (s, spin) => [
  ball([0, 0, -0.5], [10.4, 9.6, 9.4], enamel), cone([0, 0, -5.6], [6.6, 9.4, 3], enamel, { round: 0.8 }),
  cone([0, 0, 4.6], [11.2, 11, 1], brass, { round: 0.6 }), ball([0, 0, 5], [10.2, 10, 6], plain("#8c5230", 0.35)), ...range(9).map((i) => { const a = (i / 9) * Math.PI; return ball([Math.cos(a) * 9, Math.sin(a) * 8.8, 6.9], [1.5, 1.2, 1.2], plain("#a8683c", 0.4)); }), ...range(7).map((i) => { const a = ((i + 0.5) / 7) * Math.PI; return ball([Math.cos(a) * 6.6, Math.sin(a) * 6.6, 9.3], [1.5, 1.2, 1.1], plain("#a8683c", 0.4)); }),
  rod([0, 0, 9], [0, 0, 14.4], 1.1, 0.8, brass),
  ...hoop(6.9, 1, brass, [s * 1.2, 8, -1], 24), ball([s * 1.2, 5.4, -1], [6.6, 3.2, 6.6], plain("#26334a", 0.8)), ...placed(head(s, 5.2, 6.4), [s * 1.2, 0, -1.8]),
  ball([-s * 9.8, 2, 0.4], [2, 2.6, 4], copper), rod([-s * 9.6, 2, 3], [-s * 7.4, 1, 8], 0.8, 0.8, copper),
  ...(spin === undefined ? [] : [rod([-Math.cos(spin) * 11, 0, 14], [Math.cos(spin) * 11, 0, 14], 1, 1, plain("#efe2c2", 0.4)), ball([0, 0, 14.2], 1.8, brass)]),
];
const bitOf = (turn) => [cone([0, 0, 1.4], [6.4, 6.4, 1.1], brass, { round: 0.4 }), cone([0, 0, -4.2], [0.6, 5.8, 5.2], drill(turn, 5.2))];
// Six ways to look, with four turns of the drill each: down (right, left), up (right, left), right, left.
export function pod(frame) {
  const aim = Math.floor(frame / 4), f = frame % 4, s = aim % 2 ? -1 : 1, spin = (f / 4) * Math.PI + 0.35;
  const drillAt = aim < 2 ? tilt(bitOf(f / 4), 0, [0, 0, -9]) : aim < 4 ? placed(bitOf(f / 4), [s * 5.6, 3, 11], [0, Math.PI - s * 0.3, 0], 0.72) : placed(bitOf(f / 4), [s * 10, 0, -2], [0, -s * Math.PI / 2, 0], 0.95);
  const feet = aim < 2 ? [] : [-1, 1].map((k) => ball([k * 5, 2, -10], [3, 3.4, 1.7], iron));
  return front(tilt([...body(s, spin), ...drillAt, ...feet], aim > 3 ? s * 0.09 : 0));
}
const lantern = (x, z) => [cone([x, 6, z], [2.2, 2.2, 0.6], brass), ball([x, 6, z + 2.6], [1.8, 1.8, 2.2], shine("#ffdf8a")), cone([x, 6, z + 5], [2.2, 0.8, 0.8], brass)];
// Somebody who sits and waits beside a pod that has fallen over.
const sitting = (x, z) => [ball([x, 6, z + 3.4], [3.2, 2.8, 3.8], cloth), ...placed(head(-1, 3.4, 0), [x, 6.4, z + 9]), rod([x - 1.4, 8, z + 1], [x - 5, 9, z + 0.6], 1.3, 1.1, plain("#47506b")), rod([x + 1.6, 8, z + 1], [x + 5, 9, z + 0.6], 1.3, 1.1, plain("#47506b"))];
export const wreck = () => front([...tilt([...body(1).slice(0, -13), ...tilt(bitOf(0.2), 0, [0, 0, -9])], -1.15, [-6, -3, -2], 0.92), ...sitting(9, -11.5), ...lantern(17, -11.5)]);
// Those who wait above. Two pictures: standing, and waving.
export const crew = (f) => front([rod([-1.7, 0, -11], [-1.5, 0, -5], 1.7, 1.6, plain("#47506b")), rod([1.7, 0, -11], [1.5, 0, -5], 1.7, 1.6, plain("#47506b")), ball([-1.9, 1, -11.4], [2, 2.6, 1.2], dark), ball([1.9, 1, -11.4], [2, 2.6, 1.2], dark), ball([0, 0, -2], [4, 3.4, 5], cloth), ...placed(head(1, 4, 0.6), [0, 0, 6]), rod([-3.4, 1, 0.6], [-5, 1.4, -4.4], 1.2, 1.1, cloth), f ? rod([3.4, 1, 1], [7, 1.4, 6.4], 1.2, 1.1, cloth) : rod([3.4, 1, 0.6], [5, 1.4, -4.4], 1.2, 1.1, cloth), ball(f ? [7.4, 1.4, 7] : [5.1, 1.4, -5], 1.3, skin)]);
export const balloon = () => front([ball([0, 0, 12], [12, 12, 13], cloth), ...[-0.5, 0.5].map((k) => ball([k * 9, 2.5, 12], [4.4, 10, 12.7], cream)), cone([0, 0, -1.4], [1.6, 3, 1.4], brass), ...[-1, 1].map((k) => rod([k * 3, 0, 0], [k * 5, 0, -12], 0.4, 0.4, cream)), box([0, 0, -15], [6.4, 4.5, 4.4], wood, { round: 0.7 }), box([0, 0, -11], [6.9, 5, 0.6], copper, { round: 0.4 })]);

// ---- Finds, each about 20 by 20
const petals = (n, r, size, m, y = 0) => range(n).map((i) => ball([Math.cos((i / n) * TAU) * r, y, Math.sin((i / n) * TAU) * r], size, m));
const gear = (r, m, y) => [cone([0, y, 0], [r, r, 1], m, { turn: [0, 0, Math.PI / 2] }), ...range(9).map((i) => { const a = (i / 9) * TAU; return box([Math.cos(a) * r, y, Math.sin(a) * r], [1.1, 1, 1.1], m, { turn: [0, -a, 0] }); })];
const FINDS = [
  () => [cone([0, 0, 0], [7.4, 7.4, 1.4], red, { turn: [0, 0, Math.PI / 2], round: 0.8 }), ...hoop(6.2, 0.9, plain("#e8705a", 0.6), [0, 2, 0]), ...[[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([x, z]) => ball([x, 2.4, z], 1.15, dark))],
  () => tilt([ball([0, 0, 6], [3.9, 1.6, 5], steel), ball([0, 1.2, 6.2], [2.7, 1, 3.7], plain("#7c8894", 0.9)), ...tube([[0, 0, 2], [0, 0, -4], [0, 0, -8.4]], 0.9, 1.5, steel)], 0.6),
  () => tilt([...hoop(3.5, 1.15, brass, [0, 0, 5.6]), rod([0, 0, 2.2], [0, 0, -8.4], 1.15, 1.15, brass), box([2.2, 0, -7.4], [2.2, 0.8, 0.9], brass, { round: 0.2 }), box([1.9, 0, -4.6], [1.8, 0.8, 0.8], brass, { round: 0.2 })], -0.7),
  () => [...range(30).map((i) => { const a = i * 0.44, r = 7.2 * Math.exp(-a * 0.16), k = r * 0.42; return ball([Math.cos(a) * (r - k * 0.4), 0.13 * i * 0.6, Math.sin(a) * (r - k * 0.4)], [k + 0.5, k * 0.8 + 0.5, k + 0.5], i % 3 ? plain("#cfa06a", 0.3) : plain("#a87848", 0.3)); })],
  () => tilt([cone([0, 0, 0], [5.6, 0.5, 8], bone, { round: 0.6 }), box([0, 0, -7], [5.6, 2.6, 1.8], plain("#a58c66", 0.1), { round: 1 }), ...[-1, 1].map((s) => cone([s * 5.2, 0, -4.4], [1.9, 0.2, 3], bone, { round: 0.3 }))], 0.25),
  () => tilt([rod([0, 0, -8], [0, 0, 7], 2.7, 2.1, bone), ...[4.4, 1.4, -1.6].map((z) => ball([0, 2.1, z], [0.9, 0.8, 0.9], dark)), ball([-1.4, 0, -8.4], 2.3, bone), ball([1.4, 0, -8.4], 2.3, bone), cone([0, 0, 7.6], [2.4, 1.8, 0.8], red)], 0.8),
  () => [ball([0, 0, 0], 7, plain("#3fae9b", 1, 0.3)), ball([-2.6, 5.4, 2.8], [1.5, 0.8, 1.9], shine("#e2fff6")), ...[0.6, -0.9].flatMap((a) => tube(range(9).map((i) => { const t = -1.4 + i * 0.35; return [Math.sin(t) * 7.3, Math.cos(t) * 7.3, Math.sin(t * 2 + a) * 2.4 + a * 3]; }), 0.55, 0.55, plain("#b98a58"))), ball([0, 0, 7], 1.7, plain("#2d8a7c", 0.8))],
  () => [...[-1, 1].map((s) => ball([0, -1.6, s * 2.2 - 1.2], [8.6, 4.4, 2.4], plain(s > 0 ? "#7c8fa6" : "#5e7288", 0.3), { turn: [0, 0, s * 0.45] })), ball([0, 2.6, 0], 3.9, plain("#fbeef2", 1, 0.05)), ball([-1.2, 5.9, 1.4], 0.8, shine("#ffffff"))],
  () => [cone([0, 0, 0], [7, 3.4, 5.4], plain("#4f9a86", 0.6, 0.6), { round: 0.7 }), cone([0, 0, -5.4], [8, 7, 0.9], brass, { round: 0.5 }), ball([0, 0, -7.6], 1.9, iron), ...hoop(2.2, 0.8, brass, [0, 0, 7.6]), ball([3.4, 5, -1], [2, 1, 2.6], plain("#dcd6c4", 0.1))],
  () => [...tube([[0.6, 0, -8.4], [0, 0, -3], [0, 0, 1]], 2, 1.5, plain("#cfe8dc", 0.2)), ball([0, 0, 2.4], [8, 7, 4.8], (out, p, n, w) => { const s = noise(p[0] * 0.55, p[1] * 0.55, 3) > 0.62, c = hex(s ? "#eafff6" : "#36c9b4"); for (let i = 0; i < 3; i++) out[i] = c[i] * 1.15; return s ? -1 : 0.4; }), cone([0, 0, -1], [6.4, 6.8, 0.7], plain("#bff5e4", 0.2)), ...tube([[4.8, 1, -8.4], [4.6, 1, -5]], 1.1, 0.9, plain("#cfe8dc")), ball([4.7, 1, -4.4], [3, 2.8, 1.9], plain("#36c9b4", 0.4))],
  () => [ball([0, 0, 0], [7.4, 5.6, 6.4], plain("#f0992a", 1, 0.5), { lump: 1.1 }), ball([-2.4, 4.8, 2.2], [1.8, 0.8, 1.3], shine("#ffeaa8")), ball([1.2, 5.3, -0.8], [2, 0.7, 1], dark), ...[-1, 0, 1].flatMap((k) => [rod([1.2 + k, 5.6, -0.8], [0.4 + k * 2.2, 5.8, 1.6], 0.24, 0.2, dark), rod([1.2 + k, 5.6, -0.8], [0.4 + k * 2.2, 5.8, -3.2], 0.24, 0.2, dark)])],
  () => [box([0, 0, -2.6], [7.4, 5, 4], plain("#8c3f58", 0.5), { round: 0.9 }), box([0, -4.4, 4.6], [7.4, 1, 4], plain("#a8506c", 0.5), { round: 0.8 }), box([0, 0, 1.4], [6.2, 4, 0.6], brass), ball([0, 1, 4.2], [1.5, 1.5, 1.5], cream), cone([0, 1, 2.6], [2.6, 0.6, 1.4], cream), ...tube([[7.6, 0, -2], [9.6, 0, -2], [9.6, 0, 1]], 0.6, 0.6, brass), ball([0, 5.4, -2.6], [1.4, 0.7, 1.4], brass)],
  () => [...range(6).map((i) => { const a = (i / 6) * TAU + 0.3; return cone([Math.cos(a) * 4.2, 0, Math.sin(a) * 4.2], [3.1, 0.3, 4.4], steel, { turn: [0, Math.PI / 2 - a, 0], round: 0.2 }); }), ball([0, 0, 0], 4.4, plain("#8fa2c2", 1, 0.5), { lump: 0.6 }), ball([0, 4, 0], [1.9, 1, 1.9], shine("#d8ecff"))],
  () => [ball([0, 0, -0.6], [7, 6, 6.2], rock("#2b2024", "#4b363a", 0.5), { lump: 1.6 }), ...[[-2.4, 1.4, 2], [2, -1.6, 2.4], [0.4, 3.2, 1.5], [3.6, 2, 1.2], [-3.6, -2, 1.4]].map(([x, z, r]) => ball([x, 4.6, z - 0.6], [r, 1.7, r * 0.8], shine(r > 1.8 ? "#ffb03a" : "#ff6a26"))), cone([0.4, 1, 6.8], [1.9, 0.1, 2.6], shine("#ffd873"))],
  () => [cone([0, 0, -0.6], [7.4, 7.4, 2.6], brass, { turn: [0, 0, Math.PI / 2], round: 0.6 }), cone([0, 2.8, -0.6], [6, 6, 0.6], shine("#fff0c0"), { turn: [0, 0, Math.PI / 2] }), rod([0, 3.8, -0.6], [0, 3.8, 3.2], 0.5, 0.4, dark), rod([0, 3.8, -0.6], [2.8, 3.8, -1.8], 0.5, 0.4, dark), ...[-1, 1].map((s) => ball([s * 4.6, 0, 6.8], [2.7, 2.4, 1.9], red, { turn: [0, s * 0.6, 0] })), rod([0, 0, 6.6], [0, 0, 8.6], 0.8, 0.8, iron), ...[-1, 1].map((s) => ball([s * 4.4, 0, -8], 1.3, iron))],
  // Keepsakes
  () => [ball([0, 0, 5.4], [3.8, 3, 3], brass), ...hoop(6, 1.5, brass, [0, 1.8, -1.6]), ball([0, 3, -7.6], 2.3, brass), ball([-1.2, 2.8, 6], 0.7, dark), ball([1.2, 2.8, 6], 0.7, dark), ball([0, 3.2, 4.4], [1.3, 0.8, 0.6], plain("#a86f20"))],
  () => [...tube([[-7, 0, 3], [-3, 1, 5.6], [2, 1.6, 4.6], [6.4, 0, 2.6], [3, 2, -0.6], [-3, 2.4, 0]], 2.3, 2.3, chalk), ...tube([[2.4, 2.4, 1], [3.4, 2, -3.6], [2.6, 2, -8]], 2.4, 2.6, chalk), ...range(3).map((i) => rod([1 + i * 1.7, 2, -8], [0.8 + i * 1.8, 2, -10.4], 0.5, 0.4, chalk)), ...[-1.4, -5].map((z) => ball([3.2, 3.8, z], [2.4, 1, 0.8], cloth))],
  () => tilt([rod([0, 0, -7], [0, 0, 1.6], 4.4, 4.4, glass), cone([0, 0, 4.4], [4, 1.7, 2.2], glass, { round: 0.4 }), rod([0, 0, 6], [0, 0, 8.4], 1.6, 1.6, glass), cone([0, 0, 9.4], [1.8, 1.5, 1.2], plain("#b08050")), box([0, 4, -2.6], [2.8, 0.7, 4], cream, { round: 0.3 }), ...[0, -2, -4].map((z) => box([0, 4.8, z], [1.8, 0.2, 0.3], dark))], 0.5),
  () => tilt(body(1).slice(0, 26), 0.2, [0, 0, 1], 0.8).map((o) => ({ ...o, m: o.m === enamel ? plain("#7c9a86", 0.35, 0.7) : o.m })),
  () => tilt([ball([0, 0, -2.4], [8.6, 4, 2.6], plain("#b0506a", 0.05, 0.4)), ball([3.4, 0, 0.2], [5, 4, 3.7], plain("#c8607c", 0.05, 0.4)), ball([-2.4, 0, 0.8], [4, 2.9, 1.2], plain("#5d2438")), ball([4.6, 3, 2.6], 1.7, cream), box([0, 0, -4.8], [8, 3.4, 0.6], plain("#6b4a38"), { round: 0.4 })], -0.12),
];

// ---- What is stuck in the earth, or lives there
const stone = (f) => front([ball([0, 0, 0], [13.2 - (f % 2), 9, 12.6 - (f === 1 ? 1.6 : 0)], rock("#6d6a72", "#b3aeab", 0.2), { lump: 2.4, turn: [f, f * 1.3, f * 2] }), ball([-4 + f * 3, 4, 4 - f * 2], [7, 6, 6], rock("#77747c", "#bdb8b2", 0.25), { lump: 1.6 })]);
const loose = () => front([ball([0, 0, 0.4], [12.6, 9, 12.4], rock("#8a6f58", "#d3b591", 0.25), { lump: 1.8 }), ...tube([[-7, 8, 7], [-2, 9.3, 2.6], [-3.6, 9.2, -2], [2, 9, -7.4]], 0.7, 0.5, dark), ...tube([[-2, 9.4, 2.6], [4, 8.8, 4], [8, 7, 1.8]], 0.6, 0.4, dark)]);
const ember = (f) => front([ball([0, 0, 0], [12.4, 8, 12], rock("#33211f", "#5e3a32", 0.3), { lump: 2 }), ...[[-4, 4, 3.6], [4.4, 1.6, 3.8], [-1.6, -5, 4], [6, -5.6, 2.4], [-7.4, -2, 2.4], [1.6, 8, 2.4]].map(([x, z, r], i) => ball([x, 7.4 - Math.abs(x) * 0.18, z], [r * (0.88 + 0.12 * Math.sin((f / 4) * TAU + i)), 2.2, r * 0.7], shine(i % 2 ? "#ff7a26" : "#ffb648")))]);
const vent = () => front([cone([0, 0, -6], [14, 9, 8], rock("#2f2427", "#6a4c48", 0.3), { lump: 1.6 }), cone([0, 0, 3.6], [9, 7.6, 3], rock("#4a3230", "#87584a", 0.3), { lump: 1 }), cone([0, 3, 6.6], [5.6, 5.6, 1.4], shine("#ff7a26"))]);
// The door: a round stone lid in a frame of three cells by two. It has as many knockers as it wants
// knocks. The last frames have light in the cracks.
const door = (f) => {
  const need = f % 2 ? 3 : 2, hot = f >= 2, stoneA = rock("#5d5c6c", "#8d8a96", 0.22);
  return front([box([0, -4, 0], [44, 4, 28.6], stoneA, { round: 1 }), ...[-1, 1].map((s) => box([s * 41, 1, 0], [3.4, 5, 28.4], rock("#7b7886", "#aaa5ac", 0.3), { round: 0.8 })), box([0, 1, 26], [44, 5, 2.8], rock("#7b7886", "#aaa5ac", 0.3), { round: 0.8 }),
    ...[-1, 1].map((s) => box([s * 18.6, 2, -2], [17.6, 3.4, 23.4], plain("#3f5a5c", 0.5, 0.5), { round: 0.8 })), box([0, 1, -2], [0.9, 3, 23.4], hot ? shine("#ffe08a") : dark),
    ...range(8).flatMap((i) => [-1, 1].map((s) => ball([(i - 3.5) * 9.4, 6, s * 20 - 2], 1.3, brass))),
    ...range(need).flatMap((i) => { const x = (i - (need - 1) / 2) * 24; return placed([ball([0, 0, 5], [4.4, 3, 3.6], brass), ...hoop(6.4, 1.5, brass, [0, 2, -3]), ball([0, 3.4, -9.4], 2.3, brass)], [x, 7, 1], 0, 1); })]);
};
const WORM = [plain("#f0b9c4", 0.45, 0.25), plain("#d98ca2", 0.45, 0.25)];
const wormHead = (f) => { const a = (f / 16) * TAU; return front(placed([ball([0, 0, 0], [13, 10.6, 10.6], WORM[0]), ball([8.6, 2, 0], [6, 8, 8], WORM[1]), ball([12.6, 3.4, 0], [3.2, 4.8, 4.8], plain("#4a1a2c", 0.6)), ...range(7).map((i) => { const b = (i / 7) * TAU; return cone([14, 3.4 + Math.sin(b) * 4.2, Math.cos(b) * 4.6], [1.1, 0.1, 1.9], bone, { turn: [0, Math.PI / 2, 0] }); }), ...[-1, 1].flatMap((s) => tube([[2, 7, s * 7], [4, 9, s * 11.6], [8, 9, s * 14]], 1, 0.6, WORM[1]))], [0, 0, 0], [0, -a, 0])); };
const wormBody = (f) => front([ball([0, 0, 0], [11.6 - f * 2.4, 10 - f * 2, 11.6 - f * 2.4], WORM[f % 2]), ball([0, 1.6, 0], [10.2 - f * 2.2, 9.6 - f * 2, 10.2 - f * 2.2], WORM[0])]);

// ---- Above: the winch over the shaft with its bell, and the hut
const winch = () => front([...[-1, 1].flatMap((s) => [rod([s * 25, 0, -44], [s * 19, 0, 34], 2.6, 2.2, wood), rod([s * 25, -9, -44], [s * 19, -7, 34], 2.4, 2, wood), rod([s * 23, 0, -14], [s * 23, -8, 8], 1.2, 1.2, iron)]), rod([-25, 0, 34], [25, 0, 34], 2.9, 2.9, wood), cone([0, 0, 34], [7.4, 7.4, 2.6], iron, { turn: [0, 0, Math.PI / 2] }), cone([0, 3, 34], [4.4, 4.4, 1], brass, { turn: [0, 0, Math.PI / 2] }), box([0, -4, 42], [30, 9, 1.4], plain("#a8483c", 0.2, 0.4), { turn: [0, 0.0, 0.3] }), rod([-19, 3, 28], [-19, 3, 22], 0.6, 0.6, iron), cone([-19, 3, 18], [5, 2.6, 3.8], brass, { round: 0.5 }), ball([-19, 3, 13.4], 1.4, iron), ...placed(lantern(0, 0), [21, 0, 16])]);
const hut = () => front([box([0, -10, -14], [34, 12, 22], wood, { round: 0.6 }), ...range(7).map((i) => box([-30 + i * 10, 2.2, -14], [0.5, 0.5, 22], plain("#5b3a24"))), ...[-1, 1].map((s) => box([s * 18, -8, 17], [23, 17, 1.8], plain("#a8483c", 0.15, 0.5), { turn: [0, s * 0.62, 0], round: 0.4 })), ball([0, -8, 12], [16, 9, 12], wood), box([-12, 3, -18], [8, 1.4, 17], plain("#4a6a70", 0.3), { round: 0.5 }), ball([-6.4, 5, -18], 1.2, brass), box([14, 3, -10], [9, 1.2, 8], cream, { round: 0.5 }), box([14, 4, -10], [7.4, 1, 6.4], shine("#ffcf6a")), box([14, 5, -10], [0.6, 0.8, 6.6], cream), box([14, 5, -10], [7.6, 0.8, 0.6], cream), rod([20, -10, 20], [20, -10, 36], 3.4, 3.4, plain("#8a6a5c", 0.1, 0.5)), box([26, 6, -31], [7, 5, 5], plain("#9a6a40", 0, 0.5), { round: 0.6 })]);

// The room behind the last door, 240 by 170: a bed in the dark. Frame 1: somebody sits up. Frame 2: nobody.
const quilt = (out, p) => { const a = (Math.floor(p[0] / 9) + Math.floor(p[2] / 7 + p[1] / 9)) & 1, c = hex(a ? "#8a4a6a" : "#d8a05a"), k = 0.85 + 0.3 * noise(p[0] * 0.4, p[1] * 0.4, p[2] * 0.4); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return 0; };
const paper = (out, p) => { const u = ((p[0] % 22) + 22) % 22 - 11, v = ((p[2] % 22) + 22) % 22 - 11, dot = Math.hypot(u, v) < 2.6, c = hex(dot ? "#8d7a9a" : "#5a4668"); for (let i = 0; i < 3; i++) out[i] = c[i]; return 0; };
const room = (f) => front([
  box([0, -46, 0], [120, 3, 86], paper), box([0, 0, -78], [120, 48, 7], wood, { round: 0.5 }), box([0, -40, -66], [120, 3, 5], cream),
  box([-6, -14, -58], [54, 20, 4], wood, { round: 1 }), ...[-58, 46].map((x) => box([x, -14, x < 0 ? -40 : -50], [3, 21, x < 0 ? 32 : 20], wood, { round: 1.4 })), box([-6, -14, -51], [51, 19, 5], cream, { round: 2.4 }), box([-44, -14, -42], [11, 14, 5], white, { round: 3.6, turn: [0, 0.3, 0] }),
  ...(f === 2 ? [ball([14, -12, -44], [30, 19, 5], quilt, { lump: 1.6 })] : [ball([12, -13, -43], [36, 19, 9.6], quilt), ball([26, -12, -42], [16, 13, 9], quilt)]),
  ...(f === 0 ? placed(head(1, 9, 0), [-40, -8, -32], [0, 1.35, 0]) : []),
  ...(f === 1 ? [ball([-27, -12, -29], [9.4, 8, 12], plain("#e9e0f2", 0, 0.2)), ...placed(head(1, 9.4, 0, 1.5), [-26, -9, -9]), rod([-20, -6, -26], [-9, -2, -33], 3, 2.4, plain("#e9e0f2"))] : []),
  // A small table with a lamp, a window that shows earth, a peg with a helmet, and one slipper.
  box([72, -20, -48], [15, 13, 1.6], wood, { round: 0.6 }), ...[-1, 1].map((s) => rod([72 + s * 11, -14, -48], [72 + s * 12, -14, -71], 1.6, 1.4, wood)), cone([72, -18, -44], [6, 4, 2], brass, { round: 0.5 }), rod([72, -18, -42], [72, -18, -30], 1.2, 1.2, brass), cone([72, -18, -24], [11, 5.6, 6], f ? shine("#ffe9a8") : plain("#7a6a5a", 0.1)),
  box([12, -42, 22], [21, 3, 21], wood, { round: 0.6 }), box([12, -39, 22], [17.4, 1.4, 17.4], plain("#2c1d18", 0, 0.9)), box([12, -37, 22], [1.1, 1.4, 18], wood), box([12, -37, 22], [18, 1.4, 1.1], wood),
  rod([-84, -44, 20], [-84, -34, 22], 1.6, 1.4, brass), ball([-84, -32, 14], [10, 9, 8], brass), ball([-84, -23, 16], [3, 2, 3], shine("#ffe9a0")), box([-84, -30, 7.6], [11, 9.4, 1.4], brass, { round: 0.6 }), ...tube([[-92, -32, 6], [-93, -31, -10], [-91, -31, -26]], 3, 3.4, red),
  ball([-14, 14, -68], [9, 4.4, 3], plain("#b0506a", 0, 0.4)), ball([-10, 14, -66], [5.4, 4.4, 4], plain("#c8607c", 0, 0.4)), box([-10, 12, -71.4], [58, 22, 0.7], plain("#6a7f86", 0, 0.6), { round: 0.6 }),
]);

// ---- Signs for the shop, 40 by 40
const SIGNS = [
  () => [rod([0, 0, -11], [0, 0, 8], 8, 8, plain("#56b8cc", 0.8)), ball([0, 0, 9], [8, 8, 5], plain("#7ad0e0", 0.8)), ...[-7, 3].map((z) => cone([0, 0, z], [8.8, 8.8, 1.1], brass)), rod([0, 0, 13], [0, 0, 17], 2, 2, brass), rod([-5, 0, 17], [5, 0, 17], 1.3, 1.3, red)],
  () => placed(bitOf(0.3), [0, 0, 5], 0, 2),
  () => [box([0, 0, -4], [14, 9, 9], wood, { round: 1 }), ...[-9, 9].map((x) => box([x, 1, -4], [1.4, 9.4, 9.6], brass, { round: 0.4 })), ...placed(FINDS[0](), [-5, 0, 7], [0.4, 0.4, 0], 0.7), ...placed(FINDS[7](), [5, 0, 8], 0, 0.7)],
  () => [ball([0, 0, 2], 4, brass), rod([0, 0, 0], [0, 0, -15], 1.8, 1.8, brass), ...[0, 1, 2].map((i) => { const a = (i / 3) * TAU + 0.5; return ball([Math.cos(a) * 9.6, 0, 2 + Math.sin(a) * 9.6], [8.4, 1.6, 3.8], cream, { turn: [0, -a, 0] }); })],
  () => [...placed(bitOf(0.3), [0, 0, 3], [0, Math.PI, 0], 1.5), box([0, 0, -8], [12, 6, 3], enamelOf("#a86a44"), { round: 1 }), ...[-1, 1].map((s) => cone([s * 11, 0, -1], [3, 0.4, 4.4], brass, { turn: [0, 0, 0] }))],
  () => [...placed(FINDS[15](), [-3, 0, 2], 0, 1.35), ...[[11, 9, 2.6], [13, -3, 2.2], [9, -12, 2.8]].map(([x, z, r]) => ball([x, 0, z], r, rock("#6d6a72", "#b3aeab", 0.4), { lump: 0.8 }))],
  () => placed(balloon0(), [0, 0, -1], 0, 0.82),
  () => [ball([0, 0, -1], [10, 8, 12], plain("#dff2fb", 0.5)), ...[-1, 1].map((s) => rod([s * 8, 0, 5], [s * 14, 1, -6], 4, 3.4, plain("#dff2fb", 0.5))), ...range(3).map((i) => rod([-5 * Math.cos((i * Math.PI) / 3), 8, -5 * Math.sin((i * Math.PI) / 3)], [5 * Math.cos((i * Math.PI) / 3), 8, 5 * Math.sin((i * Math.PI) / 3)], 0.9, 0.9, plain("#4aa6d0", 0.6))), ...hoop(5, 1.7, white, [0, 2, 11])],
];
const enamelOf = (c) => plain(c, 0.5);
const balloon0 = () => [ball([0, 0, 7], [12, 12, 12], red), ...[-0.5, 0.5].map((k) => ball([k * 9, 2.5, 7], [4.4, 10, 11.7], cream)), ...[-1, 1].map((k) => rod([k * 3, 0, -4], [k * 5, 0, -12], 0.6, 0.6, cream)), box([0, 0, -15], [6.4, 4.5, 4.4], wood, { round: 0.7 })];

// ---- The list of pictures: name, file, size in the game, anchor, frames, columns, image pixels for one of the game
export const sprites = [];
const add = (name, file, width, height, frames, density, draw, more = {}) => sprites.push({ name, file, width, height, frames, density, draw, x: more.x ?? 0, y: more.y ?? 0, columns: more.columns ?? frames });
const flat = (name, file, width, height, frames, density, pixel, more = {}) => add(name, file, width, height, frames, density, (f) => paint(width, height, density, (x, y) => pixel(f, x, y), more.samples ?? 2), more);
const solid = (name, file, width, height, frames, density, shapes, more = {}) => add(name, file, width, height, frames, density, (f) => render(shapes(f), { width, height, anchor: [more.x ?? width / 2, more.y ?? height / 2], density, shadow: 0, samples: 3, rays: 4, fade: more.fade ?? 1 }), { x: width / 2, y: height / 2, ...more });

for (let n = 0; n < 6; n++) {
  flat(`earth${n + 1}`, "earth", 30, 30, 36, 2.6, (f, x, y) => [...E.lit(n, (f % 6) * 30 + x, Math.floor(f / 6) * 30 + y), 1], { columns: 6 });
  flat(`back${n + 1}`, "earth", 30, 30, 36, 1.6, (f, x, y) => [...E.back(n, (f % 6) * 30 + x, Math.floor(f / 6) * 30 + y), 1], { columns: 6 });
  flat(`rim${n + 1}`, "earth", 30, 30, E.SHAPES.length, 2.6, (f, x, y) => E.rim(n, E.SHAPES[f], x, y), { columns: 12 });
}
const N = F.LEVELS;
// All pictures of darkness are drawn as one, because there are so many small ones.
const P = F.SQUARE / F.STEP + 5, EDGE = F.STEP * 2.5;
add("dark", "dark", P * F.STEP, P * F.STEP, N ** 4, 1 / F.STEP, (f) => paint(P, P, 1, (x, y) => F.dark([f % N, Math.floor(f / N) % N, Math.floor(f / N ** 2) % N, Math.floor(f / N ** 3)], x * F.STEP - EDGE, y * F.STEP - EDGE), 1), { columns: N * N, x: EDGE, y: EDGE });
// Where one layer ends, its earth hangs down into the next.
for (const n of [0, 1, 3]) flat(`seam${n + 1}`, "earth", 30, 30, 6, 2.6, (f, x, y) => E.seam(n, f * 30 + x, y), { columns: 6 });

solid("pod", "things", 48, 50, 24, 3.4, pod, { x: 24, y: 27, columns: 8 });
// An echo: the pod as a pale light in the color of its digger.
add("ghost", "things", 48, 50, 4, 2.4, (f) => {
  const picture = render(pod(f), { width: 48, height: 50, anchor: [24, 27], density: 2.4, shadow: 0, samples: 3, rays: 4, fade: 1 });
  const { bytes } = picture;
  for (let i = 0; i < bytes.length; i += 4) {
    const k = Math.min(255, 70 + 1.0 * Math.max(bytes[i], bytes[i + 1], bytes[i + 2]));
    bytes[i] = bytes[i + 2] = k; bytes[i + 1] = Math.max(0, (k - 215) * 2); bytes[i + 3] *= 0.72;
  }
  return { bytes, magenta: true };
}, { x: 24, y: 27, columns: 4 });
solid("wreck", "things", 56, 40, 1, 3.4, wreck, { x: 26, y: 26 });
solid("crew", "things", 26, 34, 2, 3.4, crew, { x: 12, y: 18 });
solid("balloon", "things", 32, 52, 1, 3.4, balloon, { x: 16, y: 28 });
solid("find", "things", 24, 24, FINDS.length, 4, (f) => front(FINDS[f]()), { columns: 10 });
solid("stone", "things", 34, 34, 3, 3, stone);
solid("loose", "things", 34, 34, 1, 3, loose);
solid("ember", "things", 32, 32, 4, 3, ember);
solid("vent", "things", 34, 34, 1, 3, vent, { x: 17, y: 19 });
solid("door", "things", 96, 62, 4, 3, door, { columns: 2, x: 48, y: 31 });
solid("wormhead", "things", 40, 40, 16, 3, wormHead, { columns: 8 });
solid("wormbody", "things", 26, 26, 3, 3, wormBody);
solid("winch", "things", 72, 104, 1, 3, winch, { x: 36, y: 56 });
solid("hut", "things", 90, 90, 1, 3, hut, { x: 45, y: 52 });
solid("room", "room", 240, 160, 3, 2.6, room, { x: 120, y: 80, columns: 1 });
flat("sky", "sky", 480, 300, 1, 2, (f, x, y) => F.sky(x, y));
flat("turf", "things", 38, 26, 8, 3.4, F.turf, { x: 4, y: 14 });
flat("cracks", "things", 30, 30, 4, 3, F.cracks);
flat("water", "things", 30, 30, 32, 2, (f, x, y) => F.water((f % 8) + 1, Math.floor(f / 8), x, y), { columns: 8 });
flat("gas", "things", 50, 50, 12, 1.6, (f, x, y) => F.gas(f >= 6, f % 6, x, y), { x: 10, y: 10, columns: 6 });
flat("fire", "things", 40, 170, 6, 2, F.fire, { x: 20, y: 170 });
flat("warn", "things", 40, 40, 4, 2, F.warn, { x: 20, y: 26 });
flat("bit", "things", 12, 12, 40, 3, (f, x, y) => F.bit(Math.floor(f / 4), f % 4, x, y), { x: 6, y: 6, columns: 20 });
flat("ring", "things", 120, 120, 8, 1.6, F.ring, { x: 60, y: 60 });
flat("glint", "things", 30, 30, 6, 3, F.glint, { x: 15, y: 15 });
add("glow", "things", 64, 64, 1, 2, () => { const p = paint(64, 64, 2, F.glow); return { ...p, mask: new Uint8Array(p.width * p.height).fill(255) }; }, { x: 32, y: 32 });

solid("sign", "screen", 40, 40, 8, 4, (f) => front(SIGNS[f]()));
flat("tube", "screen", 220, 22, 2, 3.4, F.tube, { columns: 1 });
flat("air", "screen", 6, 12, 3, 3, F.air);
flat("mark", "screen", 12, 28, 1, 4, (f, x, y) => F.mark(x, y), { x: 6 });
flat("card", "screen", 164, 58, 4, 3.4, F.card, { columns: 2 });
flat("button", "screen", 200, 46, 2, 3.4, F.button);
flat("sheet", "screen", 352, 330, 1, 2, (f, x, y) => F.sheet(x, y));
flat("strip", "screen", 300, 26, 1, 2, (f, x, y) => F.strip(x, y));
flat("coin", "screen", 16, 16, 1, 5, (f, x, y) => F.coin(x, y));
flat("stick", "screen", 80, 80, 2, 2.5, F.stick, { x: 40, y: 40 });
flat("arrow", "screen", 40, 44, 1, 4, (f, x, y) => F.arrow(x, y), { x: 20 });
flat("alarm", "screen", 180, 240, 1, 1, (f, x, y) => F.alarm(x, y));
flat("slot", "screen", 20, 20, 2, 4, F.slot);
