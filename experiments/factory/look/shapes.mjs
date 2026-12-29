// The solid things of Wickwork, built from shapes and lit by the renderer of Smolony.
// X points right, y towards the viewer, z up. A tile is 32 wide, and 32 / DOWN deep, because
// the ground is seen from above at an angle.
import { ball, box, cone, DOWN, hash, noise, placed, rod } from "../../smolony/look/render.mjs";
import * as M from "../../smolony/look/materials.mjs";

const range = (n) => Array.from({ length: n }, (_, i) => i);
const TAU = Math.PI * 2;
const hex = (text) => [1, 3, 5].map((i) => (parseInt(text.slice(i, i + 2), 16) / 255) ** 2);
// Clean paint and metal, less rough than the materials of a colony.
const paint = (color, gloss = 0.35, much = 0.12) => M.plain(color, gloss, much);
// Something that glows: below 0 it takes no light.
const glow = (color, k = 1) => { const c = hex(color); return (out) => { for (let i = 0; i < 3; i++) out[i] = c[i] * k; return -1; }; };
const clear = (color, dark = 0.5) => { const c = hex(color); return (out, p, n) => { const k = dark + 0.9 * Math.max(0, n[2] * 0.6 + n[1] * 0.4) + 0.5 * Math.max(0, -n[0]); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return 1; }; };

const TEAL = paint("#2f7f86"), RED = paint("#b8452f"), CREAM = paint("#efe2bf", 0.2), NAVY = paint("#2c3f63"), PLUM = paint("#6d4a78");
const COPPER = paint("#d9793f", 0.9), BRASS = paint("#e0ab42", 0.9), IRON = paint("#4a4e57", 0.6), STEEL = paint("#b4bec6", 0.9);
const WAX = paint("#f0c95c", 0.5), SAND = paint("#e6cf96", 0, 0.35), DARK = paint("#1b1613", 0, 0.1), WHITE = paint("#f4efe2", 0.25), LIGHT_WOOD = M.paleWood;

// ---- Goods, about 15 wide, standing on 0, 0

const lump = (x, y, z, r, m, k = 1) => ball([x, y, z], [r, r * 0.95, r * 0.8], m, { melt: k });
// A broken stone: two blocks through each other, turned by chance.
const stone = (x, y, z, r, m, seed) => [0, 1].map((k) => box([x, y, z], [r * 0.72, r * 0.66, r * 0.6], m, { turn: [hash(seed, k) * 3, hash(seed, k, 1) - 0.5, hash(seed, k, 2) - 0.5], round: r * 0.16 }));
export const GOODS = {
  wax: () => [lump(-2.6, 0.8, 3, 4.2, WAX, 1.4), lump(3, 1.6, 2.6, 3.6, WAX, 1.4), lump(0.8, -2.6, 4.4, 3.8, WAX, 1.4)],
  sand: () => [cone([0, 0, 2.6], [7.4, 1.6, 2.8], SAND, { round: 0.5 }), ball([0, 0, 4.8], [2.4, 2.4, 1.4], SAND)],
  ore: () => {
    const dull = paint("#6a6570", 0.15, 0.4);
    return [...stone(-2.4, 1, 3.4, 4.8, dull, 1), ...stone(3.4, 0.4, 2.8, 4, dull, 2), ...stone(0.6, -3, 4, 4, dull, 3),
      ...[[-4.2, 3.6, 4.6], [-0.6, 3.6, 4.6], [3.6, 3.4, 3.8], [1, -0.6, 7], [-3.4, 0, 7], [5.6, 1.2, 4.6]].map(([x, y, z]) => ball([x, y, z], 1.35, COPPER))];
  },
  candle: () => [cone([0, 0, 1], [5.6, 6, 0.9], BRASS), cone([0, 0, 6.5], [3, 2.8, 5], WHITE), ball([2.4, 1.6, 9.5], [1, 1, 2], WHITE), rod([0, 0, 11], [0, 0, 13], 0.35, 0.35, DARK),
    ball([0, 0, 15], [1.8, 1.8, 3], glow("#ffb52e")), ball([0, 0.6, 14.4], [1, 1.4, 1.7], glow("#fff3b0"))],
  glass: () => placed([box([0, 0, 5.6], [6, 0.9, 5.2], clear("#8fdcf0", 0.55), { round: 0.4 }), box([-2, 1.2, 6.4], [0.7, 0.3, 3.4], glow("#f2ffff")), box([0.2, 1.2, 5.6], [0.35, 0.3, 2.2], glow("#e2fbff")),
    box([1, -3, 4.8], [6, 0.8, 4.6], clear("#62bfdd", 0.5), { round: 0.4 })], [0, 1, 0], -0.12),
  copper: () => { const bar = (x, y, z, turn = 0) => placed([box([0, 0, 0], [5, 2, 1.5], COPPER, { round: 0.6 })], [x, y, z], turn); return [...bar(-0.4, 3.4, 2, 0.04), ...bar(0.6, -2.4, 2, -0.05), ...bar(0, 0.6, 6, 0.08)]; },
  lamp: () => [cone([0, 0, 1.4], [4.6, 4, 1.4], TEAL), cone([0, 0, 3.6], [2, 2, 0.9], BRASS), ball([0, 0, 8.8], [4.6, 4.6, 5], glow("#ffd766")), ball([-1.2, 2.6, 10], [2, 2, 2.6], glow("#fffbe0")), cone([0, 0, 14.2], [2, 1.4, 0.8], BRASS)],
  mirror: () => placed([cone([0, 0, 0], [6.8, 6.8, 0.8], COPPER), cone([0, 0, 0.8], [5.4, 5.4, 0.4], clear("#dfeaf5", 0.62)), box([-1.4, 1.4, 1.3], [0.7, 3, 0.1], glow("#ffffff"), { turn: [0.7] }), rod([0, 6.4, 0], [0, 9.4, 0], 1.1, 1.4, COPPER)], [0, 1, 7.4], [0, 0, -0.7]),
  lantern: () => [cone([0, 0, 1], [5.2, 5, 1], RED), box([0, 0, 6], [2.9, 2.9, 4], glow("#ffc94d")), ball([0, 3, 6], [1.5, 0.6, 2.6], glow("#fff8d0")), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => rod([a * 3.7, b * 3.7, 1], [a * 3.7, b * 3.7, 10.4], 0.65, 0.65, RED))),
    cone([0, 0, 12], [5.8, 2, 1.8], RED), ball([0, 0, 14.2], 1.3, BRASS)],
  beacon: () => [cone([0, 0, 1.2], [6.6, 6.2, 1.2], BRASS), ball([0, 0, 8.8], [6, 6, 6.6], clear("#a9ecff", 0.7)), ...[-3.2, 0, 3.2].map((z) => cone([0, 0, 8.8 + z], [z ? 5.7 : 6.7, z ? 5.7 : 6.7, 0.5], BRASS)), ball([0, 3.6, 9.4], [2.3, 2.9, 2.6], glow("#ffffff")), cone([0, 0, 16], [3, 1, 1], BRASS)],
};

// ---- Machines. Frame 0 stands still, 1 to 8 work.

const foot = (m = M.stones) => box([0, 0, 1], [13, 17, 1.2], m, { round: 0.5 });
const bolts = (z, w = 11.6, d = 15.6) => [-1, 1].flatMap((a) => [-1, 1].map((b) => ball([a * w, b * d, z], 0.8, BRASS)));

export function digger(frame) {
  // A wheel of buckets that faces the viewer, between two legs.
  const turn = (-frame / 8) * (TAU / 6), hub = [0, 2, 13], r = 9.4;
  const at = (a, k, y = 0) => [hub[0] + Math.cos(a) * k, hub[1] + y, hub[2] + Math.sin(a) * k];
  return [box([0, 0, 0.9], [13, 17, 0.9], M.planks, { round: 0.4 }), ...bolts(2), box([0, 3, 1.9], [10, 7, 0.3], DARK),
    box([0, -11, 4], [9, 4, 3], TEAL, { round: 1 }),
    rod([-11, 7.4, 1], at(0, 0, 5.4), 1, 0.9, NAVY), rod([11, 7.4, 1], at(0, 0, 5.4), 1, 0.9, NAVY),
    ...range(30).map((i) => rod(at((i / 30) * TAU, r - 2.6), at(((i + 1) / 30) * TAU, r - 2.6), 1.5, 1.5, CREAM)),
    ...range(3).map((i) => rod(at(turn + (i / 3) * Math.PI, -r + 3), at(turn + (i / 3) * Math.PI, r - 3), 0.9, 0.9, CREAM)),
    ...range(6).map((i) => { const a = turn + (i / 6) * TAU; return box(at(a, r), [1.7, 3, 2.3], RED, { turn: [0, -a], round: 0.5 }); }),
    ball(at(0, 0, 6), [1.9, 1.2, 1.9], BRASS)];
}

export function kiln(frame) {
  const flicker = frame ? 0.9 + 0.35 * hash(frame, 4) : 0;
  return [foot(), cone([0, -1, 5], [12, 11.6, 4], M.brick), ball([0, -1, 8.6], [11.6, 11.6, 8.4], M.brick), cone([0, -1, 9.2], [12, 12, 0.8], IRON),
    cone([0, 11.4, 6], [5.4, 5.4, 1.6], IRON, { turn: [0, 0, Math.PI / 2] }), ball([0, 12.6, 6], [4.2, 1.6, 4.2], frame ? glow("#ff8a1f", flicker) : DARK),
    ...(frame ? [ball([Math.sin(frame * 2.4), 13.6, 5], [2.4, 1, 2.6 + hash(frame, 1)], glow("#ffe27a"))] : []),
    cone([4.6, -7, 18], [3.4, 2.8, 5.6], M.brick), cone([4.6, -7, 23.6], [3.6, 3.6, 0.9], IRON), cone([4.6, -7, 24.5], [2.2, 2.2, 0.2], DARK)];
}

export function splitter(frame) {
  const turn = (frame / 8) * (TAU / 4);
  return [box([0, 0, 0.9], [15.4, 23, 0.9], IRON, { round: 0.4 }), ...bolts(2, 13, 20),
    ...placed([cone([0, 0, 2], [14, 14, 0.6], BRASS), cone([0, 0, 2.5], [12.4, 12.4, 0.5], NAVY),
      ...range(4).flatMap((i) => { const a = (i / 4) * TAU; return [rod([Math.cos(a) * 3, Math.sin(a) * 3, 3], [Math.cos(a) * 11.6, Math.sin(a) * 11.6, 3], 0.8, 0.8, BRASS), ball([Math.cos(a + 0.785) * 9, Math.sin(a + 0.785) * 9, 3], 1.3, CREAM)]; }),
      ball([0, 0, 3], [2.6, 2.6, 1.4], BRASS)], [0, 0, 0], turn).map((o) => o)];
}

export function bench(frame) {
  // The hammer goes up slowly and falls fast.
  const t = frame ? (frame - 1) / 8 : 0, up = frame ? (t < 0.7 ? t / 0.7 : (1 - t) / 0.3) : 0.35, z = 9.6 + up * 6.4;
  return [foot(M.planks), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box([a * 10, b * 12, 4], [1.4, 1.6, 3.4], M.wood))),
    box([0, 0, 7.6], [12.4, 15.6, 1], M.planks, { round: 0.3 }), box([0, 3, 9.2], [4.6, 5, 0.8], IRON, { round: 0.3 }),
    ...[-1, 1].map((a) => rod([a * 7.4, -4, 8], [a * 7.4, -4, 22], 1.2, 1.2, RED)), box([0, -4, 22.4], [9.4, 2.8, 1.8], RED, { round: 0.5 }), ball([0, -4, 24.6], [2.6, 2.6, 1.2], BRASS),
    rod([0, 0, z + 3], [0, -2, 22], 1, 1, STEEL), box([0, 1.6, z + 2], [4, 4, 2.4], STEEL, { round: 0.6 }),
    ...(frame === 8 || frame === 1 ? range(6).map((i) => ball([Math.cos(i * 1.1) * 6.4, 5 + Math.sin(i * 1.1) * 6, 11 + (i % 3)], 0.7, glow("#ffe48a"))) : []),
    cone([-9, 11, 9.6], [1.8, 2.1, 1.4], COPPER), rod([8, 8, 9], [10.6, 13, 9], 0.6, 0.6, LIGHT_WOOD), box([10.6, 13, 9.4], [1.8, 1, 0.9], IRON)];
}

export function smith(frame) {
  const a = (frame / 8) * (TAU / 3), lit = frame > 0;
  return [foot(), cone([0, -1, 6], [12.4, 11.4, 5], NAVY), ...range(3).map((i) => cone([0, -1, 2.6 + i * 4], [12.7 - i * 0.4, 12.6 - i * 0.4, 0.5], BRASS)),
    box([0, 11, 5], [3.4, 1.4, 3.8], DARK, { round: 0.3 }), cone([0, -1, 11.6], [10.4, 10, 0.8], BRASS),
    ball([0, -1, 16], [6.4, 6.4, 6], lit ? glow("#ffe08a", 0.95) : clear("#8cc4d4", 0.4)),
    ...range(3).map((i) => { const b = a + (i / 3) * TAU; return ball([Math.cos(b) * 5, -1 + Math.sin(b) * 5, 16], [2.5, 2.5, 3.4], lit ? glow("#ffffff") : clear("#cfeaf2", 0.6)); }),
    ...range(6).map((i) => { const b = ((i + 0.5) / 6) * TAU; return rod([Math.cos(b) * 8.6, -1 + Math.sin(b) * 8.6, 11.6], [Math.cos(b) * 7.4, -1 + Math.sin(b) * 7.4, 21.4], 0.7, 0.7, BRASS); }),
    cone([0, -1, 23], [8.6, 2, 2], PLUM), ball([0, -1, 25.6], 1.5, BRASS)];
}

// ---- The land and the water

const BOULDER = paint("#8d8f8c", 0.08, 0.35), CLIFF = paint("#77736c", 0.05, 0.4);
export function field(kind, i) {
  const some = (n, r, make) => range(n).flatMap((k) => { const a = k * 2.4 + i * 1.9, d = 2 + 11 * Math.sqrt((k + 0.4) / n); return make(Math.cos(a) * d, (Math.sin(a) * d) / DOWN, r * (0.75 + 0.6 * hash(k, i, 5)), k + i * 10); });
  if (kind === "wax") return some(4, 4, (x, y, r, k) => [ball([x, y, r * 0.3], [r * 1.2, r * 1.15, r], WAX, { melt: 2 }), ball([x + r, y + r * 0.7, r * 0.1], [r * 0.7, r * 0.7, r * 0.55], WAX, { melt: 2 }), ...(k % 2 ? [ball([x - r, y + r * 0.5, r * 0.1], r * 0.5, WAX, { melt: 2 })] : [])]);
  if (kind === "sand") return some(3, 5.4, (x, y, r, k) => [ball([x, y, -0.6], [r * 1.6, r * 1.3, r * 0.62], SAND, { melt: 3 }), ...(k % 2 ? [ball([x + r * 1.5, y + r, 0], [1.4, 1.2, 1], CREAM)] : [])]);
  const dull = paint("#64606e", 0.15, 0.35);
  return some(4, 4.4, (x, y, r, k) => [...stone(x, y, r * 0.4, r * 1.15, dull, k), ...range(3).map((j) => ball([x + (j - 1) * r * 0.6, y + r * 0.3 * (j % 2 ? 2 : 0.6), r * (j % 2 ? 0.9 : 1.1)], r * 0.36, COPPER))]);
}
export const rock = (i) => [...stone(-1 + i * 2, 0, 4, 11, BOULDER, 5 + i), ...stone(7 - i * 14, 8, 2, 6, BOULDER, 7 + i), ...stone(-8 + i * 15, -5, 2, 5, BOULDER, 9 + i)];

export const pier = () => {
  const d = 32 / DOWN;
  return [box([0, 0, 1.6], [15.6, 1.5 * d - 1, 1.1], M.deck), ...range(4).map((k) => box([12, (k - 1.5) * d, 2.4], [2, 2, 3], M.wood)),
    ...[-1, 0, 1].flatMap((k) => placed([ // a chest that takes in what comes from the left
      box([-1, 0, 4.4], [11, 15.4, 2.6], TEAL, { round: 0.6 }), box([-1, 0, 7.2], [9, 13.2, 0.5], DARK), ...[-1, 1].map((a) => box([-1, a * 15, 7.4], [11.4, 1.2, 0.8], BRASS)), ...[-1, 1].map((a) => box([-1 + a * 10.8, 0, 7.4], [1, 15.6, 0.8], BRASS)),
      box([-1, 0, 7.9], [1.1, 13, 0.5], BRASS), box([-1, 0, 7.9], [9, 1.1, 0.5], BRASS), box([-14.4, 0, 2.6], [1.8, 11, 0.7], IRON)], [0, k * d, 0])),
    ...[-1.5, 1.5].flatMap((k) => [rod([10, k * (d - 1), 0], [10, k * (d - 1), 13], 1.2, 1.2, M.wood), ball([10, k * (d - 1), 14], 2, BRASS)])];
};

export function lighthouse(lit) {
  return [...stone(0, 3, 0, 20, CLIFF, 3), ...stone(12, 9, 0, 10, CLIFF, 4), ...stone(-12, 9, 0, 9, CLIFF, 6), ...stone(2, 14, 0, 8, CLIFF, 8),
    ...range(5).map((i) => cone([0, 0, 10 + i * 10], [9.6 - i * 0.9, 8.7 - i * 0.9, 5], i % 2 ? RED : WHITE)),
    box([0, 9, 9], [2.4, 1, 4], NAVY, { round: 0.3 }), ...[24, 42].map((z, i) => ball([-1, 7.6 - i * 1.6, z], [1.4, 1, 1.9], DARK)),
    cone([0, 0, 56], [7.8, 8.2, 1], IRON), ...range(10).map((i) => { const a = (i / 10) * TAU; return rod([Math.cos(a) * 7.4, Math.sin(a) * 7.4, 57], [Math.cos(a) * 7.4, Math.sin(a) * 7.4, 60], 0.35, 0.35, IRON); }),
    cone([0, 0, 62], [4.6, 4.6, 5], lit ? glow("#fff0a8") : clear("#7fa6b4", 0.35)), ...range(6).map((i) => { const a = ((i + 0.5) / 6) * TAU; return rod([Math.cos(a) * 4.8, Math.sin(a) * 4.8, 57], [Math.cos(a) * 4.8, Math.sin(a) * 4.8, 67], 0.45, 0.45, IRON); }),
    cone([0, 0, 70], [6.4, 1.2, 3.2], RED), ball([0, 0, 74], 1.3, BRASS)];
}

export const buoy = (lit) => [cone([0, 0, 1.6], [5.4, 4.2, 2], RED), cone([0, 0, 3.8], [4.4, 4, 0.5], CREAM), rod([0, 0, 4], [0, 0, 11], 1.1, 0.9, IRON), cone([0, 0, 11.4], [2.6, 2.6, 0.6], BRASS), ball([0, 0, 14.4], [2.6, 2.6, 3], lit ? glow("#ffd35c") : clear("#6f8d99", 0.35)), cone([0, 0, 18], [3.2, 0.6, 1.4], BRASS)];

export const boat = () => placed([ball([0, 0, 2.4], [16, 6.4, 4.6], RED), box([0, 0, 6.6], [13, 4.4, 1.6], M.planks, { round: 0.8 }), box([-4, 0, 9.6], [3.8, 3, 3], CREAM, { round: 0.5 }), box([-4, 0, 13], [4.6, 3.8, 0.6], TEAL, { round: 0.3 }), box([-4, 3, 10], [1.8, 0.3, 1.2], NAVY),
  rod([4, 0, 6], [4, 0, 19], 0.6, 0.45, M.wood), rod([4, 0, 18], [12, 0, 8], 0.2, 0.2, M.wood), ball([4, 0, 19.6], 1, BRASS)], [0, 0, 0], 1.25);
export { noise };
