// The things of Smolony, built from shapes. Buildings look along +y, towards the viewer, before they are turned.
import { ball, box, cone, damaged, DOWN, gable, hash, noise, placed, rod, sheet, spire } from "./render.mjs";
import * as M from "./materials.mjs";

const between = (seed, i, low, high) => low + (high - low) * hash(seed, i, 77);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const TAU = Math.PI * 2;
const linen = M.plain("#d9cba8");
const blade = (x, y, high, lean, a, m, r = 0.24) => { const mid = [x + Math.cos(a) * lean * 0.35, y + Math.sin(a) * lean * 0.35, high * 0.6]; return [rod([x, y, 0], mid, r, r * 0.8, m), rod(mid, [x + Math.cos(a) * lean, y + Math.sin(a) * lean, high], r * 0.8, r * 0.2, m)]; };

// ---- Parts of buildings

const barrel = (x, y, r = 2.2) => [cone([x, y, r * 0.75], [r * 0.88, r, r * 0.75], M.planks), cone([x, y, r * 2.1], [r, r * 0.88, r * 0.6], M.planks), ...[0.45, 1.5, 2.4].map((k) => cone([x, y, r * k], [r * 1.03, r * 1.03, 0.2], M.iron)), cone([x, y, r * 2.72], [r * 0.7, r * 0.7, 0.06], M.dark)];
const crate = (x, y, s, turn = 0.3, z = 0) => placed([box([0, 0, s], [s, s, s], M.planks), ...[-1, 1].flatMap((a) => [box([a * s, 0, s], [0.22, s + 0.2, 0.3], M.wood), box([0, s, s + a * s * 0.86], [s + 0.2, 0.25, 0.32], M.wood), box([a * s * 0.86, s, s], [0.32, 0.25, s], M.wood)])], [x, y, z], turn);
const sack = (x, y, r = 1.8) => [ball([x, y, r * 0.8], [r, r * 0.85, r * 1.05], linen, { lump: 0.25 }), ball([x, y, r * 1.9], [r * 0.35, r * 0.35, r * 0.3], linen)];
// A log pile: `rows` layers, with the cut ends towards the viewer.
const woodpile = (x, y, wide, rows, long = 4.5) => range(rows).flatMap((k) => range(wide - k).flatMap((i) => {
  const r = 1.15, X = x + (i + k / 2) * r * 2.02, Z = r + k * r * 1.75, l = long * (0.94 + 0.12 * hash(i, k));
  return [rod([X, y - l, Z], [X, y + l - 0.4, Z], r, r * 0.97, M.bark), cone([X, y + l + r * 0.55, Z], [r * 0.86, r * 0.86, 0.25], M.endGrain, { turn: [0, 0, -Math.PI / 2] })];
}));
// A window on the wall that looks along +y, with shutters in the color of the team.
const pane = (x, y, z, w = 1.7, h = 2.5, shutters = true) => [
  box([x, y, z], [w + 0.45, 0.28, h + 0.45], M.white), box([x, y + 0.14, z], [w, 0.2, h], M.glass), box([x, y + 0.35, z - h - 0.55], [w + 0.9, 0.55, 0.3], M.white),
  ...(shutters ? [-1, 1].map((s) => box([x + s * (w * 1.5 + 0.6), y + 0.1, z], [w * 0.5, 0.26, h + 0.3], M.darkCloth, { round: 0.05 })) : []),
];
const onEnd = (shapes, x, side) => placed(shapes, [x * side, 0, 0], (-side * Math.PI) / 2); // from the +y wall to an end wall
const door = (x, y, w = 2.6, h = 6.4) => [box([x, y, h], [w + 0.6, 0.35, h + 0.6], M.white), box([x, y + 0.2, h - 0.1], [w, 0.3, h - 0.3], M.darkCloth), ...[-0.5, 0.5].flatMap((s) => [0.6, 1.4].map((k) => box([x + s * w, y + 0.42, h * k], [w * 0.32, 0.14, h * 0.28], M.cloth))), ball([x + w * 0.75, y + 0.7, h * 0.95], 0.28, M.brass)];
const chimney = (x, y, from, to, r = 2.3) => [box([x, y, (from + to) / 2], [r, r, (to - from) / 2], M.brick), box([x, y, to], [r + 0.5, r + 0.5, 0.5], M.stones), box([x, y, to + 0.9], [r * 0.7, r * 0.7, 0.5], M.brick), box([x, y, to + 1.3], [r * 0.4, r * 0.4, 0.16], M.dark)];
// Walls with a roof on them. `end` is what fills the triangle under the ridge.
const roofed = (a, b, z, high, over, m, end) => [gable([0, 0, z - 0.2], [a, b, (high * b) / (b + over)], end), gable([0, 0, z - (over * high) / (b + over)], [a + over * 0.8, b + over, high + (over * high) / (b + over) + 0.4], m, { shell: 1.1 }), rod([-a - over * 0.8, 0, z + high + 0.55], [a + over * 0.8, 0, z + high + 0.55], 0.6, 0.6, M.wood)];

const TURN = 0.45; // how far buildings are turned, so that two of their sides show

// ---- Buildings from the first stones to the ruin. A frame for each: started, half built,
// done, damaged, and what is left. `marks` are the places for smoke, fire, a flag and sails.

const beam = (from, to, r = 0.55, m = M.paleWood) => rod(from, to, r, r * 0.94, m);
// The things that builders leave around.
const planks = (x, y, turn, n = 4) => placed(range(n).flatMap((k) => range(3).map((i) => box([0.3 * hash(k, i), i * 1.7 - 1.7, 0.35 + k * 0.62], [6.4 - 0.4 * hash(i, k, 2), 0.75, 0.26], M.paleWood))), [x, y], turn);
const blocks = (x, y) => range(9).map((i) => box([x + (i % 3) * 2.3 + 0.5 * hash(i, 1), y + (Math.floor(i / 3) % 2) * 1.9, 0.8 + (i > 5 ? 1.5 : 0)], [1.0, 0.8, 0.7], M.rock("#aaa191", 0.1), { turn: [hash(i, 4) - 0.5], round: 0.14 }));
const trestle = (x, y, turn) => placed([beam([-4, 0, 4], [4, 0, 4], 0.5), ...[-3, 3].flatMap((s) => [beam([s, 0, 4], [s, 1.8, 0], 0.34), beam([s, 0, 4], [s, -1.8, 0], 0.34)]), rod([-6, 0.3, 4.9], [5, -0.2, 4.9], 0.62, 0.55, M.bark)], [x, y], turn);
const ladder = (x, y, high) => [-1, 1].map((s) => beam([x + s * 1.1, y + 3, 0], [x + s * 1.1, y, high], 0.27)).concat(range(Math.floor(high / 2)).map((i) => { const t = (i + 0.6) / Math.floor(high / 2); return beam([x - 1.1, y + 3 * (1 - t), high * t], [x + 1.1, y + 3 * (1 - t), high * t], 0.18); }));
const started = (a, b, z) => [
  box([0, 0, 0.8], [a + 0.8, b + 0.8, 0.8], M.stones), box([0, 0, 1.5], [a - 1.2, b - 1.2, 0.3], M.soil), ...range(4).map((i) => beam([-a + 1, -b + 2 + i * (2 * b - 4) / 3, 2], [a - 1, -b + 2 + i * (2 * b - 4) / 3, 2], 0.5)),
  ...[-1, 1].flatMap((s) => [-1, 1].map((t) => beam([s * (a - 0.4), t * (b - 0.4), 1], [s * (a - 0.4), t * (b - 0.4), z * (0.62 + 0.1 * s * t)], 0.7))), beam([-a + 0.4, -b + 0.4, z * 0.66], [a - 0.4, -b + 0.4, z * 0.5], 0.5), beam([0, -b + 0.4, 1], [0, -b + 0.4, z * 0.58], 0.6), beam([-a + 0.4, -b + 0.4, z * 0.35], [-a + 0.4, b * 0.4, 1.4], 0.4),
  ...planks(-a * 0.4, b + 5, 0.12), ...blocks(a * 0.35, b + 3.4), ...trestle(a * 0.1, 0, 0.5),
];
// A frame of posts. The walls stand up to half of it, and the roof has only its rafters.
const halfway = (a, b, z, high, wall, spired) => [
  box([0, 0, 0.9], [a + 0.8, b + 0.8, 0.9], M.stones), box([0, 0, z * 0.24], [a, b, z * 0.24], wall), box([0, 0, z * 0.48 + 0.1], [a - 1, b - 1, 0.12], M.dark),
  ...range(6).flatMap((i) => [-1, 1].map((t) => beam([-a + 0.4 + i * (a - 0.4) * 0.4, t * (b - 0.4), 1], [-a + 0.4 + i * (a - 0.4) * 0.4, t * (b - 0.4), z], i % 5 ? 0.42 : 0.7))), ...[-1, 1].flatMap((s) => [-0.34, 0.34].map((t) => beam([s * (a - 0.4), t * b, 1], [s * (a - 0.4), t * b, z], 0.42))),
  ...[-1, 1].flatMap((t) => [beam([-a, t * (b - 0.4), z], [a, t * (b - 0.4), z], 0.6), beam([t * (a - 0.4), -b, z], [t * (a - 0.4), b, z], 0.6), beam([-a + 0.6, t * (b - 0.4), z * 0.5], [-a * 0.6, t * (b - 0.4), z], 0.36), beam([a - 0.6, t * (b - 0.4), z * 0.5], [a * 0.6, t * (b - 0.4), z], 0.36)]),
  ...(spired ? [...range(5).flatMap((i) => [-1, 1].flatMap((t) => { const u = (i / 2 - 1) * a; return [beam([u, t * b, z], [u * 0.06, 0, z + high], 0.42), beam([t * a, u, z], [0, u * 0.06, z + high], 0.42)]; }))]
    : [...range(6).flatMap((i) => [-1, 1].map((t) => beam([-a + 0.4 + i * (a - 0.4) * 0.4, t * (b + 1), z - 0.6], [-a + 0.4 + i * (a - 0.4) * 0.4, 0, z + high], 0.42))), beam([-a, 0, z + high], [a, 0, z + high], 0.55)]),
  // A scaffold on the front.
  ...[-0.8, 0, 0.8].flatMap((x) => [beam([x * a, b + 4.4, 0], [x * a, b + 4.4, z * 0.95], 0.36, M.wood), beam([x * a, b + 4.4, z * 0.55 - 0.6], [x * a, b, z * 0.55 - 0.6], 0.3, M.wood)]), box([0, b + 2.6, z * 0.55], [a * 0.92, 1.9, 0.26], M.planks), ...ladder(a * 0.45, b + 5.2, z * 0.58),
  ...planks(-a * 0.5, b + 9, 0.12, 3), ...barrel(a * 0.9, b + 7, 1.5),
];
// Black rafters show in the holes of a roof.
const rafters = (a, b, z, high) => range(9).flatMap((i) => [-1, 1].map((t) => beam([-a + 0.6 + i * (a - 0.6) * 0.25, t * (b + 0.4), z - 1], [-a + 0.6 + i * (a - 0.6) * 0.25, t * 0.2, z + high - 1.6], 0.42, M.char)));
// The walls up to a ragged height, with burnt beams on them.
const ruin = (shapes, a, b, z, hits) => [
  ...damaged(shapes.filter((o) => o.at[2] - o.reach < z * 0.4 && o.at[2] < z * 1.5).map((o) => ({ ...o, below: z * 0.42, ...((o.kind === 1 || o.kind === 3) && o.size[2] > 3 && o.size[0] > 8 && o.size[1] > 8 ? { hollow: 1.3 } : {}) })), hits), box([0, 0, 1.9], [a * 0.95, b * 0.95, 0.5], M.char, { lump: 0.9 }),
  ...range(11).map((i) => { const x = (hash(i, 1) - 0.5) * 1.7 * a, y = (hash(i, 2) - 0.45) * 1.9 * b, w = hash(i, 3) * 6.28, l = 4 + 6 * hash(i, 4), up = 2.4 + 2 * hash(i, 8); return beam([x - Math.cos(w) * l, y - Math.sin(w) * l, up], [x + Math.cos(w) * l, y + Math.sin(w) * l, up + (i % 3 ? 5 : z * 0.45) * hash(i, 5) + 1.5], 0.6, M.char); }),
  ...range(22).map((i) => { const x = (hash(i, 11) - 0.5) * 1.6 * a, y = (hash(i, 12) - 0.5) * 1.6 * b, r = 0.8 + 1.3 * hash(i, 13); return box([x, y, 2.2 + r * 0.4], [r, r * 0.8, r * 0.6], i % 3 ? M.rock("#8f8577", 0) : M.char, { turn: [i, 0.4, 0.3], round: 0.15 }); }),
  ...range(26).map((i) => { const w = i * 2.4, k = 1.02 + 0.32 * hash(i, 6), r = 0.7 + 1.1 * hash(i, 7); return box([Math.cos(w) * a * k, Math.sin(w) * b * k + 1, r * 0.5], [r, r * 0.8, r * 0.6], i % 3 ? M.rock("#8f8577", 0.05) : M.char, { turn: [w, 0.4, 0.3], round: 0.15 }); }),
];
// Puts the frames of a building together. `[a, b, z, high]` are half its length and width, its walls and roof.
function building({ size: [a, b, z, high], done, wall, spired, hits, marks, turn, extra = [], early }) {
  const all = done();
  const frames = [
    () => (early ? early(0) : started(a, b, z)), () => (early ? early(1) : halfway(a, b, z, high, wall, spired)), () => all,
    () => [...damaged(all, hits), ...(spired ? [] : rafters(a, b, z, high)), ...extra], () => ruin(all.filter((o) => o.m !== M.ember), a, b, z, hits.map(([x, y, zz, r]) => [x * 1.1, y * 1.2, z * 0.5, r * 1.1])),
  ];
  return { marks: { fire: hits.slice(0, 3).map(([x, y, zz]) => [x, y, zz]), ...marks }, turn, frames: (k) => placed(frames[k](), [0, 0], turn) };
}

function houseDone() {
  const [a, b, z] = [15, 10.5, 18];
  return [
    box([0, 0, 0.9], [a + 0.8, b + 0.8, 0.9], M.stones), box([0, 0, z / 2], [a, b, z / 2], M.clapboard), ...roofed(a, b, z, 14, 2.2, M.roof, M.clapboard),
    ...[-1, 1].flatMap((s) => [-1, 1].map((t) => box([s * a, t * b, z / 2], [0.55, 0.55, z / 2], M.white))),
    ...chimney(17, 0, 0, 38.5, 2.4), box([17, 0, 6], [2.7, 4.2, 6], M.brick), spire([17, 0, 12], [2.7, 4.2, 4], M.brick),
    ...door(-1.5, b), box([-1.5, b + 2.4, 0.6], [4.2, 2.3, 0.6], M.stones), box([-1.5, b + 3.8, 0.25], [4.8, 2.6, 0.3], M.stones),
    ...placed([gable([0, 0, 0], [3.2, 5.0, 2.6], M.roof, { shell: 0.7 })], [-1.5, b + 2, 14.2], Math.PI / 2), ...[-5.5, 2.5].map((x) => rod([x, b + 4.4, 0.6], [x, b + 4.4, 15], 0.42, 0.38, M.white)),
    ...pane(-10, b, 8.6), ...pane(8.4, b, 8.6), ...[-10, 8.4].flatMap((x) => [box([x, b + 0.9, 4.3], [2.4, 0.8, 0.7], M.wood), ...range(7).map((i) => ball([x - 2 + i * 0.66, b + 1 + 0.4 * hash(i, 3), 5.4 + 0.5 * hash(i, 5)], 0.62, i % 2 ? M.leaves("#4c7a34", "#8bb04a") : M.plain(["#d8482f", "#f0cf57", "#e88aa8"][i % 3])))]),
    ...onEnd([...pane(-6.4, 0, 8.6, 1.4, 2.2), ...pane(6.4, 0, 8.6, 1.4, 2.2)], a, 1),
    ...barrel(-13, b + 3.4, 1.9), ...crate(-9, b + 4.4, 1.5, 0.5), ...sack(7, b + 2.6), ...sack(10, b + 3.4, 1.6),
  ];
}

function cabinDone() {
  const [a, b, z] = [14, 9.5, 17];
  return [
    box([0, 0, 0.8], [a + 0.6, b + 0.6, 0.8], M.stones), box([0, 0, z / 2], [a, b, z / 2], M.logs), ...roofed(a, b, z, 13, 2, M.shakes, M.barnboard),
    ...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => range(8).map((i) => rod([s * a, t * (b + 1.7), 1.6 + i * 2.1], [s * a, t * b, 1.6 + i * 2.1], 0.9, 0.9, M.bark)))),
    box([-15.4, -2, 7], [2.6, 4, 7], M.stones), spire([-15.4, -2, 14], [2.6, 4, 4], M.stones), box([-15.4, -2, 25], [1.9, 1.9, 10], M.stones), box([-15.4, -2, 35], [2.3, 2.3, 0.5], M.stones), box([-15.4, -2, 35.6], [1, 1, 0.2], M.dark),
    ...door(3.4, b, 2.5, 6), box([3.4, b + 2, 0.5], [3.8, 2, 0.5], M.stones), ...pane(-6.6, b, 8, 1.8, 2.2), box([10, b + 0.4, 8.5], [1.7, 0.2, 3.6], M.banner),
    ...onEnd([...pane(5.4, 0, 8, 1.4, 1.9)], a, -1),
    ...woodpile(-12, b + 5, 5, 3, 3), ...barrel(12, b + 3, 1.8),
  ];
}

// `grand` is the town center of a Province: a golden dome, long banners and a balustrade.
function townDone(grand = false) {
  const [a, b, z] = [31, 15, 25], windows = [-24.5, -15, 15, 24.5];
  const corner = (x, y) => range(8).map((i) => box([x, y, 2 + i * 3.1], [i % 2 ? 1.3 : 1.9, i % 2 ? 1.9 : 1.3, 1.35], M.white, { round: 0.08 }));
  const belfry = [
    box([0, 0, 45], [6.6, 6.6, 9], M.clapboard), box([0, 0, 54.3], [7.6, 7.6, 0.7], M.white), box([0, 0, 36], [7, 7, 1], M.white),
    ...[0, 1, 2, 3].flatMap((k) => placed([box([0, 6.6, 48.6], [2.7, 0.4, 2.7], M.white, { round: 0.1 }), ball([0, 6.95, 48.6], [2.15, 0.4, 2.15], M.clock), box([0, 6.65, 41], [1.5, 0.3, 2], M.dark)], [0, 0], (k * Math.PI) / 2)),
    ...[-1, 1].flatMap((s) => [-1, 1].map((t) => rod([s * 5.4, t * 5.4, 54], [s * 5.4, t * 5.4, 62], 0.85, 0.75, M.white))), ball([0, 0, 58.4], [2.2, 2.2, 2.4], M.brass), cone([0, 0, 56.3], [2.9, 2.2, 0.7], M.brass),
    box([0, 0, 62.4], [7.2, 7.2, 0.7], M.white),
    ...(grand ? [
      cone([0, 0, 64.4], [6.4, 6.0, 1.8], M.white), ball([0, 0, 66], [6.9, 6.9, 8.4], M.brass), ...range(8).map((i) => rod([Math.cos(i * TAU / 8) * 6.8, Math.sin(i * TAU / 8) * 6.8, 66.6], [Math.cos(i * TAU / 8) * 1.2, Math.sin(i * TAU / 8) * 1.2, 74.2], 0.42, 0.3, M.white)),
      cone([0, 0, 76.4], [1.9, 1.7, 2.4], M.white), ball([0, 0, 79], [1.9, 1.9, 1.7], M.brass), rod([0, 0, 80], [0, 0, 87], 0.36, 0.2, M.brass), ball([0, 0, 83.4], 1.0, M.brass),
    ] : [spire([0, 0, 63], [7.6, 7.6, 16], M.roof), rod([0, 0, 78], [0, 0, 84], 0.3, 0.2, M.iron), ball([0, 0, 80], 0.9, M.brass), rod([-2.4, 0, 82.4], [2.4, 0, 82.4], 0.24, 0.24, M.brass)]),
  ];
  return [
    box([0, 0, 1.3], [a + 1, b + 1, 1.3], M.stones), box([0, 0, z / 2], [a, b, z / 2], M.brick), box([0, 0, 13.6], [a + 0.4, b + 0.4, 0.5], M.white), box([0, 0, z - 0.6], [a + 0.9, b + 0.9, 0.7], M.white),
    ...roofed(a, b, z, 15, 3, M.roof, M.brick), ...[-1, 1].flatMap((s) => corner(s * a, b)), ...corner(a, -b), ...belfry,
    // The front with its columns.
    box([0, b + 2, z / 2], [9.6, 4, z / 2], M.brick), ...placed(roofed(5, 9.6, 0, 9, 1.6, M.roof, M.white), [0, b + 2, z], Math.PI / 2),
    box([0, b + 9, 1.4], [11, 4.4, 1.4], M.stones), box([0, b + 13.6, 0.9], [11, 1.4, 0.9], M.stones), box([0, b + 15.6, 0.45], [11, 1.4, 0.45], M.stones),
    ...[-8.6, -3.6, 3.6, 8.6].flatMap((x) => [cone([x, b + 11, 9.8], [1.1, 0.9, 7.2], M.white), box([x, b + 11, 3.2], [1.4, 1.4, 0.5], M.white), box([x, b + 11, 17], [1.4, 1.4, 0.5], M.white)]),
    box([0, b + 9, 18.3], [11, 4.6, 0.9], M.white), box([0, b + 9, 19.6], [10.4, 4, 0.5], M.white), ...door(0, b + 6, 3.1, 7.6).map((o) => ({ ...o, at: [o.at[0], o.at[1], o.at[2] + 2.6] })),
    ...pane(-6, b + 6, 10, 1.1, 2.6, false), ...pane(6, b + 6, 10, 1.1, 2.6, false), ...[-5.4, 0, 5.4].flatMap((x) => pane(x, b + 6, 22.6, 1.2, 1.7, false)),
    ...windows.flatMap((x) => [...pane(x, b, 7.6, 1.7, 2.9), ...pane(x, b, 19, 1.7, 2.6)]), ...[-19.7, 19.7].map((x) => box([x, b + 0.7, 14.5], [1.7, 0.2, 7], M.banner)),
    ...onEnd([-8, 0, 8].flatMap((x) => [...pane(x, 0, 7.6, 1.5, 2.9), ...pane(x, 0, 19, 1.5, 2.6)]), a, 1),
    ...chimney(-23, -6, 30, 44, 2.2), ...chimney(23, -6, 30, 44, 2.2),
    ...(grand ? [
      // Dormers on the roof, golden balls along the ridge, banners between the columns, and a balustrade.
      ...[-20, -11.5, 11.5, 20].flatMap((x) => placed([box([0, 0, 0], [2.3, 4.4, 3.2], M.white), box([0, 4.5, 0.2], [1.3, 0.2, 2.2], M.glass), ...placed([gable([0, 0, 0], [4.8, 3.1, 2.6], M.roof, { shell: 0.7 })], [0, 0, 3], Math.PI / 2)], [x, 9, z + 5.2])),
      ...[-29, -20, -11, 11, 20, 29].map((x) => ball([x, 0, z + 16.6], 1.15, M.brass)), ...[-6.1, 6.1].map((x) => box([x, b + 11.2, 10.8], [1.6, 0.2, 6.2], M.banner)), box([0, b + 13.7, 16.2], [10.6, 0.25, 1.5], M.cloth),
      ...[-1, 1].flatMap((s) => [box([s * 22, b + 7, 0.8], [9.6, 1.1, 0.8], M.stones), box([s * 22, b + 7, 5.2], [9.6, 1.0, 0.5], M.white), ...range(8).map((i) => cone([s * 22 - 8.4 + i * 2.4, b + 7, 3.2], [0.55, 0.4, 1.8], M.white)), ...[-9.8, 9.8].flatMap((x) => [box([s * 22 + x, b + 7, 3.4], [1.3, 1.3, 3.4], M.stones), ball([s * 22 + x, b + 7, 8], 1.35, M.brass)])]),
    ] : [...barrel(-27, b + 4), ...barrel(-22.6, b + 5.4), ...crate(26, b + 4.6, 2.2, 0.3), ...crate(21.4, b + 5, 1.7, 0.8), ...crate(25.6, b + 4.4, 1.5, 0.7, 4.4)]),
  ];
}

function barracksDone() {
  const loops = (y, z, xs) => xs.flatMap((x) => [box([x, y, z], [0.95, 0.4, 1.5], M.wood), box([x, y + 0.2, z], [0.5, 0.4, 1.05], M.dark)]);
  return [
    box([0, 0, 7.5], [15, 15, 7.5], M.stones), box([0, 0, 15.4], [18.6, 18.6, 0.7], M.wood), box([0, 0, 22], [18, 18, 6.4], M.logs), spire([0, 0, 28.4], [20, 20, 19], M.roof),
    ...range(6).flatMap((i) => [rod([-15 + i * 6, 14.6, 11.4], [-15 + i * 6, 18.4, 14.8], 0.6, 0.6, M.wood), rod([14.6, -15 + i * 6, 11.4], [18.4, -15 + i * 6, 14.8], 0.6, 0.6, M.wood)]),
    ...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => range(6).map((i) => rod([s * 18, t * 19.8, 16.8 + i * 2.1], [s * 18, t * 18, 16.8 + i * 2.1], 0.9, 0.9, M.bark)))),
    ...door(0, 15, 3.2, 6.8), box([0, 17.4, 0.6], [4.6, 2.4, 0.6], M.stones), ...loops(15, 8, [-9.6, 9.6]), ...loops(18.6, 22.6, [-12.6, -4.2, 4.2, 12.6]), ...onEnd([...loops(0, 8, [-9, 0, 9]), ...loops(3.6, 22.6, [-12.6, -4.2, 4.2, 12.6])], 15, 1),
    box([0, 18.95, 22], [2.0, 0.2, 5], M.banner), ball([0, 0, 47.6], 0.9, M.brass),
    ...barrel(-11.4, 19.4), ...barrel(-7, 20.4, 1.9), ...range(4).map((i) => rod([9 + i * 1.1, 21.4, 0.3], [8.6 + i * 1.3, 16.4, 11.5], 0.28, 0.2, M.wood)), rod([8, 17, 7], [14.4, 17, 7], 0.35, 0.35, M.wood),
  ];
}

// The foundry: a brick hall with a tall furnace, whose mouth glows, and a shed for the castings.
const ingots = (x, y) => [[-1.6, 0], [1.6, 0], [0, 1.5]].map(([u, z]) => box([x + u, y, 0.8 + z], [1.35, 3, 0.7], M.iron, { round: 0.2 }));
function foundryDone() {
  const [a, b, z] = [17, 11, 15];
  return [
    box([0, 0, 0.9], [a + 0.8, b + 0.8, 0.9], M.stones), box([0, 0, z / 2], [a, b, z / 2], M.brick), box([0, 0, z - 0.5], [a + 0.5, b + 0.5, 0.6], M.white), ...roofed(a, b, z, 11, 2, M.roof, M.brick),
    // An opening along the ridge lets the heat out.
    box([4, 0, z + 11.6], [8, 2.6, 2.2], M.planks), gable([4, 0, z + 13.6], [9, 4.2, 2.8], M.roof, { shell: 0.8 }),
    // The furnace in front of the left half.
    box([-8.5, b + 3, 8], [6.4, 5, 8], M.stones), spire([-8.5, b + 3, 16], [6.4, 5, 7], M.stones), cone([-8.5, b + 3, 27], [3.7, 2.7, 13], M.brick), cone([-8.5, b + 3, 40.3], [3.3, 3.3, 0.8], M.stones), cone([-8.5, b + 3, 41.2], [1.9, 1.9, 0.2], M.dark),
    box([-8.5, b + 7.7, 3.4], [3.6, 0.6, 3.4], M.dark), ball([-8.5, b + 7.7, 6.6], [3.6, 0.65, 2.6], M.dark), box([-8.5, b + 8.1, 2.8], [2.6, 0.4, 2.6], M.ember), ball([-8.5, b + 8.1, 5.4], [2.6, 0.4, 2.0], M.ember),
    ...door(7.5, b, 3.4, 5.8), box([7.5, b + 2, 0.5], [5, 2, 0.5], M.stones), box([14, b + 0.5, 8.4], [1.7, 0.2, 4.2], M.banner), box([7.5, b + 0.5, 13.0], [4.6, 0.25, 1.1], M.darkCloth),
    ...onEnd([...pane(-5.4, 0, 8, 1.7, 2.4), ...pane(5.4, 0, 8, 1.7, 2.4)], a, 1),
    ...ingots(1.6, b + 7), rod([9, b + 8.5, 1.4], [17, b + 6.6, 1.9], 1.4, 1.0, M.iron), rod([16.4, b + 6.75, 1.85], [17.3, b + 6.55, 1.9], 1.25, 1.25, M.iron), ...barrel(-18.4, b + 1.5, 1.9),
  ];
}

// The blockhouse: a tower of logs with a roofed platform, inside a ring of pointed logs.
const RING = 12.5;
const pales = (x1, y1, x2, y2, high) => { const n = Math.round(Math.hypot(x2 - x1, y2 - y1) / 1.95); return range(n + 1).flatMap((i) => { const x = x1 + ((x2 - x1) * i) / n, y = y1 + ((y2 - y1) * i) / n, h = high + 1.4 * hash(Math.round(x * 9), Math.round(y * 9), 41); return [rod([x, y, 0], [x, y, h], 1.06, 0.98, M.bark), cone([x, y, h + 1.2], [0.98, 0.08, 1.3], M.paleWood)]; }); };
const stockade = (high) => [
  ...pales(-RING, -RING, RING, -RING, high), ...pales(-RING, -RING, -RING, RING, high), ...pales(RING, -RING, RING, RING, high), ...pales(-RING, RING, -3.4, RING, high), ...pales(3.4, RING, RING, RING, high),
  ...[-1, 1].flatMap((s) => [rod([s * 3.4, RING, 0], [s * 3.4, RING, high + 4], 1.3, 1.2, M.wood), rod([s * RING, RING + 1.1, high * 0.7], [s * 3.4, RING + 1.1, high * 0.7], 0.45, 0.45, M.wood)]),
];
function blockhouseDone() {
  const t = 6.4, floor = 25;
  return [
    ...stockade(9), rod([-4.6, RING, 12.4], [4.6, RING, 12.4], 0.9, 0.9, M.wood),
    box([0, -1.5, 1], [t + 0.8, t + 0.8, 1], M.stones), box([0, -1.5, floor / 2], [t, t, floor / 2], M.logs), ...[-1, 1].flatMap((s) => [-1, 1].flatMap((u) => range(11).map((i) => rod([s * t, -1.5 + u * (t + 1.5), 1.8 + i * 2.1], [s * t, -1.5 + u * t, 1.8 + i * 2.1], 0.85, 0.85, M.bark)))),
    box([0, t - 1.3, 5.4], [2.1, 0.4, 4.4], M.dark), box([0, t - 1.2, 16.5], [2.4, 0.3, 4.6], M.banner),
    // The platform with its rail, posts and roof.
    box([0, -1.5, floor + 0.5], [t + 3, t + 3, 0.7], M.planks), ...[-1, 1].flatMap((s) => [box([0, -1.5 + s * (t + 2.6), floor + 3], [t + 2.8, 0.5, 2.1], M.planks), box([s * (t + 2.6), -1.5, floor + 3], [0.5, t + 2.8, 2.1], M.planks)]),
    ...[-1, 1].flatMap((s) => [-1, 1].map((u) => rod([s * (t + 2), -1.5 + u * (t + 2), floor], [s * (t + 2), -1.5 + u * (t + 2), floor + 11], 0.75, 0.7, M.wood))), ...[-1, 1].flatMap((s) => [-1, 1].map((u) => rod([s * t, -1.5 + u * t, floor - 5], [s * (t + 2.8), -1.5 + u * (t + 2.8), floor], 0.55, 0.55, M.wood))),
    spire([0, -1.5, floor + 10.6], [t + 4.6, t + 4.6, 9], M.roof, { shell: 1 }), ball([0, -1.5, floor + 20], 0.8, M.brass),
    // A small cannon looks over the rail.
    rod([1, 1, floor + 4.6], [2.4, t + 6.2, floor + 5.4], 1.2, 0.9, M.iron), rod([2.3, t + 5.8, floor + 5.35], [2.45, t + 6.6, floor + 5.45], 1.1, 1.1, M.iron),
    ...barrel(-8.4, 7.6, 1.7), ...crate(8.4, 7.4, 1.6, 0.3),
  ];
}

function millDone() {
  return [
    cone([0, 0, 1.2], [13.2, 13, 1.2], M.stones), cone([0, 0, 18], [11.8, 8.2, 17], M.tower), cone([0, 0, 35.2], [9, 9, 0.7], M.wood), cone([0, 0, 40.6], [8.8, 1.2, 5.4], M.roof), ball([0, 0, 46.4], 0.9, M.brass),
    ...door(0, 11.6, 2.6, 6.2), box([0, 13.6, 0.5], [3.8, 2.2, 0.5], M.stones), ...pane(0, 9.6, 20, 1.3, 1.9, false), box([0, 7.8, 38.6], [1.7, 1.7, 1.9], M.wood), rod([0, 6, 39], [0, 11, 39], 0.9, 0.8, M.iron),
    ...placed(pane(0, 10, 18, 1.2, 1.7, false), [0, 0], -Math.PI / 2 + 0.3), ...sack(6, 13.4, 2), ...sack(9.4, 11.6, 1.8), ...sack(8, 14.6, 1.7), ...barrel(-8.4, 12.4, 1.9),
  ];
}
export const SAILS = 10;
export const sails = (k) => placed([
  ball([0, 0.4, 0], [1.6, 1.2, 1.6], M.iron),
  ...range(4).flatMap((i) => placed([
    rod([0, 0, 0], [0, 0, 24], 0.5, 0.36, M.wood), box([2.2, 0.1, 14.4], [2.0, 0.14, 9], M.sail, { round: 0.06 }), ...range(7).map((j) => rod([-0.4, 0.4, 5.6 + j * 2.95], [4.4, 0.4, 5.6 + j * 2.95], 0.17, 0.17, M.wood)), rod([4.4, 0.3, 5.4], [4.4, 0.3, 23.6], 0.2, 0.2, M.wood),
  ], [0, 0], [0, ((i + k / SAILS) * Math.PI) / 2, 0])),
], [0, 0, 30], TURN, 0.84); // high enough to turn above the ground


// The farm: a field with a fence, and a windmill whose sails are a picture of their own.
const MILL = [-21, -9], MILL_SIZE = 0.84;
const ROWS = 7;
function field(k) {
  const out = [box([11, 0, -0.2], [20.5, 19.5, 0.5], M.soil, { lump: 0.7 }), ...range(ROWS).map((row) => ball([11, -16.2 + row * 5.4, 0], [19.6, 1.7, 0.95], M.soil, { lump: 0.5 }))];
  for (let row = 0; row < ROWS && k; row++) for (let i = 0; i < (k === 1 ? 19 : 24); i++) {
    const x = -8 + i * (k === 1 ? 2.05 : 1.6) + 0.9 * hash(i, row), y = -16.2 + row * 5.4 + 1.1 * (hash(i, row, 2) - 0.5), h = 4.2 + 1.5 * hash(i, row, 3);
    if (k === 1) out.push(...range(3).flatMap((q) => blade(x, y, 2.6 + hash(i, row, q), 1.1, q * 2.1 + i, M.leaves("#5f8d34", "#a5c050"), 0.42)));
    else if (!(x > 20 && y > 9)) out.push(ball([x, y, h * 0.66], [0.98, 1.25, h * 0.7], k === 2 ? M.wheat : M.char, { lump: 0.55 }));
  }
  if (k === 2) for (const [x, y] of [[23.5, 12], [28, 16]]) out.push(cone([x, y, 2.2], [1.9, 0.9, 2.2], M.straw, { lump: 0.3 }), cone([x, y, 5.4], [0.9, 2.1, 1.5], M.straw, { lump: 0.4 }), cone([x, y, 4], [1.05, 1.05, 0.3], M.leather));
  const post = (x, y) => rod([x, y, 0], [x + 0.2, y, 6.4 + 0.7 * hash(x, y)], 0.7, 0.6, M.wood), rail = (x, y, u, v) => [2.4, 4.9].map((z) => rod([x, y, z], [u, v, z + 0.4 * (hash(x + u, z) - 0.5)], 0.45, 0.4, M.paleWood));
  if (k) out.push(...range(5).flatMap((i) => [post(-10 + i * 10.6, 21), ...(i < 4 && i !== 1 ? rail(-10 + i * 10.6, 21, 0.6 + i * 10.6, 21) : [])]), ...range(4).flatMap((i) => [post(32.4, -19.5 + i * 13.5), ...(i < 3 ? rail(32.4, -19.5 + i * 13.5, 32.4, -6 + i * 13.5) : [])]));
  else out.push(...[[-10, 21], [32, 21], [32, -19], [11, 21], [32, 1]].map(([x, y]) => rod([x, y, 0], [x, y, 5], 0.55, 0.45, M.paleWood)));
  return out;
}
const atMill = (shapes) => placed(shapes, MILL, TURN, MILL_SIZE);
const FIELD_HITS = [[4, 10, 2, 6], [22, -8, 2, 5.5]];
const millHits = [[3.5, 5, 41, 3.8], [-5, 8, 25, 3.6], [7, 7, 14, 3]];
const toFarm = ([x, y, z]) => [MILL[0] + (x * Math.cos(TURN) - y * Math.sin(TURN)) * MILL_SIZE, MILL[1] + (x * Math.sin(TURN) + y * Math.cos(TURN)) * MILL_SIZE, z * MILL_SIZE];
export function farm() {
  const base = cone([0, 0, 1.2], [13.2, 13, 1.2], M.stones), ring = (z, r) => range(8).map((i) => beam([Math.cos(i * TAU / 8) * r, Math.sin(i * TAU / 8) * r, z], [Math.cos((i + 1) * TAU / 8) * r, Math.sin((i + 1) * TAU / 8) * r, z], 0.42));
  const post = (from, to, r1, r2) => range(8).map((i) => beam([Math.cos(i * TAU / 8) * r1, Math.sin(i * TAU / 8) * r1, from], [Math.cos(i * TAU / 8) * r2, Math.sin(i * TAU / 8) * r2, to], 0.46));
  const frames = [
    () => [...atMill([base, cone([0, 0, 2.3], [11, 11, 0.25], M.soil), ...post(1, 11, 11.4, 10.6), ...planks(0, 17, 0.1, 3)]), ...field(0), ...blocks(-28, 12)],
    () => [...atMill([base, cone([0, 0, 9], [11.8, 10, 8], M.tower), cone([0, 0, 17.1], [8.6, 8.6, 0.2], M.dark), ...post(1, 35, 11.2, 8.2), ...ring(26, 9.1), ...ring(35, 8.2), ...ladder(3, 12.5, 18), ...planks(-7, 19, 0.2, 3)]), ...field(1)],
    () => [...atMill(millDone()), ...field(2)],
    () => [...damaged(atMill(millDone()), millHits.map((h) => [...toFarm(h), h[3] * MILL_SIZE])), ...field(2).flatMap((o) => (o.m === M.wheat ? damaged([o], FIELD_HITS) : [o]))],
    () => [...atMill(ruin(millDone(), 9.5, 9.5, 24, [[5, 8, 14, 5], [-8, 3, 15, 4]])), ...field(3).map((o) => ({ ...o, below: 3.2 }))],
  ];
  return { marks: { fire: [toFarm(millHits[0]), ...FIELD_HITS.map((h) => h.slice(0, 3))], sails: [toFarm([0, 10.6, 39])] }, turn: 0, frames: (k) => frames[k]() };
}

export const house = () => building({ size: [15, 10.5, 18, 14], done: houseDone, wall: M.clapboard, turn: TURN, hits: [[-7, 6.5, 24.5, 4.6], [9, 5.5, 25.5, 4.2], [-13, 9.5, 9, 3.4]], marks: { smoke: [[17, 0, 40]] } });
export const cabin = () => building({ size: [14, 9.5, 17, 13], done: cabinDone, wall: M.logs, turn: -TURN, hits: [[-5, 6, 23, 4.4], [8, 5, 24, 4], [12, 8.5, 8, 3]], marks: { smoke: [[-15.4, -2, 36]] } });
export const town = () => building({ size: [31, 15, 25, 15], done: townDone, wall: M.brick, turn: TURN, hits: [[-18, 9, 33, 6], [18, 8, 34, 5.4], [5.5, 6, 49, 4], [-6, 24, 29, 4], [27, 14, 11, 4]], marks: { smoke: [[-23, -6, 46], [23, -6, 46]], flag: [[-20, 34, 0], [27, 34, 0]] } });
export const province = () => building({ size: [31, 15, 25, 15], done: () => townDone(true), wall: M.brick, turn: TURN, hits: [[-18, 9, 33, 6], [18, 8, 34, 5.4], [5.5, 6, 49, 4], [-6, 24, 29, 4], [27, 14, 11, 4]], marks: { smoke: [[-23, -6, 46], [23, -6, 46]], flag: [[-20, 34, 0], [27, 34, 0]] } });
export const barracks = () => building({ size: [15, 15, 24, 19], done: barracksDone, wall: M.stones, spired: true, turn: TURN, hits: [[-6, 11.5, 36, 5.2], [13, 1, 35, 4.6], [9, 17, 21, 3.8]], marks: { flag: [[-23, 20, 0]] } });
export const foundry = () => building({ size: [17, 11, 15, 11], done: foundryDone, wall: M.brick, turn: TURN, hits: [[8, 6.5, 21, 5], [-9, -4, 23, 4.4], [15, 9, 8, 3.6], [-8, 16, 36, 3.4]], marks: { smoke: [[-8.5, 14, 42]] } });
export const blockhouse = () => building({ size: [RING, RING, 14, 10], done: blockhouseDone, wall: M.logs, turn: TURN, hits: [[-3, 6, 38, 4.6], [6, 4, 19, 3.6], [10, 12.5, 6, 4.4]], marks: { flag: [[-13.5, 15.5, 0]], gun: [[2.4, 13, 30.4]] },
  early: (k) => (k === 0
    ? [box([0, -1.5, 1], [7.2, 7.2, 1], M.stones), ...pales(-RING, -RING, RING, -RING, 9), ...pales(-RING, -RING, -RING, -2, 9), ...range(5).map((i) => rod([RING, -10 + i * 5, 0], [RING, -10 + i * 5, 3 + i % 2], 0.6, 0.5, M.paleWood)), ...[-1, 1].flatMap((s) => [-1, 1].map((u) => beam([s * 6, -1.5 + u * 6, 1], [s * 6, -1.5 + u * 6, 12 + s * 2], 0.7))), ...placed(woodpile(-5, 0, 4, 3, 5), [2, RING + 5], 0.2), ...trestle(3, 6, 0.4)]
    : [...stockade(9), box([0, -1.5, 1], [7.2, 7.2, 1], M.stones), box([0, -1.5, 7], [6.4, 6.4, 7], M.logs), box([0, -1.5, 14.1], [5.4, 5.4, 0.15], M.dark), ...[-1, 1].flatMap((s) => [-1, 1].map((u) => beam([s * 6, -1.5 + u * 6, 1], [s * 6, -1.5 + u * 6, 27], 0.7))), ...[20, 26].flatMap((z) => [-1, 1].flatMap((s) => [beam([-6, -1.5 + s * 6, z], [6, -1.5 + s * 6, z], 0.5), beam([s * 6, -7.5, z], [s * 6, 4.5, z], 0.5)])), ...ladder(1, 6.6, 15), ...planks(-3, RING + 6, 0.12, 3)]) });

// A wall of pointed logs, `long` units to both sides.
export const palisade = (long, turn) => placed([
  ...range(Math.round(long)).map((i) => { const x = -long + 1 + i * 2, h = 13 + 1.6 * hash(i, 41); return rod([x, 0, 0], [x + 0.3 * (hash(i, 42) - 0.5), 0, h], 1.08, 1.0, M.bark); }),
  ...range(Math.round(long)).map((i) => { const x = -long + 1 + i * 2, h = 13 + 1.6 * hash(i, 41); return cone([x + 0.3 * (hash(i, 42) - 0.5), 0, h + 1.4], [1.0, 0.08, 1.5], M.paleWood); }),
  rod([-long, 1.1, 4], [long, 1.1, 4], 0.45, 0.45, M.wood), rod([-long, 1.1, 10], [long, 1.1, 10], 0.45, 0.45, M.wood),
], [0, 0], turn);

// The pole stands on 0, 0. The cloth has a wave that comes back after FLAGS pictures.
export const FLAGS = 8;
export const flag = (k, high) => [
  rod([0, 0, 0], [0, 0, high], 0.5, 0.34, M.white), ball([0, 0, high + 0.3], 0.75, M.brass),
  sheet([7.4, 0.3, high - 5.2], [7, 0.16, 4.2], M.flag, { wave: { high: 1.35, long: 9.5, phase: (k / FLAGS) * TAU } }),
];

// ---- Small things

export const well = () => [
  cone([0, 0, 2.6], [4.6, 4.4, 2.6], M.stones), cone([0, 0, 5.2], [3.4, 3.4, 0.25], M.dark), ...[-1, 1].map((s) => rod([s * 4.2, 0, 3], [s * 4.2, 0, 14], 0.5, 0.45, M.wood)),
  rod([-4.6, 0, 10.4], [4.6, 0, 10.4], 0.6, 0.6, M.paleWood), rod([0, 0, 10], [0, 0, 7], 0.14, 0.14, linen), cone([0, 0, 6.4], [0.95, 1.2, 1], M.planks), gable([0, 0, 13.4], [6.6, 5.4, 4.2], M.shakes, { shell: 0.7 }), rod([-6.6, 0, 17.6], [6.6, 0, 17.6], 0.35, 0.35, M.wood),
];
export const stall = () => placed([
  ...[-1, 1].flatMap((s) => [rod([s * 8, 4, 0], [s * 8, 4, 11.4], 0.42, 0.4, M.wood), rod([s * 8, -4, 0], [s * 8, -4, 14.4], 0.42, 0.4, M.wood)]),
  ...range(8).map((i) => box([-7.7 + i * 2.2, 0.3, 13.3], [1.1, 5.9, 0.22], i % 2 ? M.white : M.cloth, { turn: [0, 0, -0.35], round: 0.05 })), ...range(8).map((i) => ball([-7.7 + i * 2.2, 5.9, 11], [1.08, 0.22, 1.1], i % 2 ? M.white : M.cloth)),
  box([0, 1.6, 2.6], [7.6, 2.5, 2.6], M.planks), box([0, 1.6, 5.4], [8.1, 3, 0.3], M.paleWood),
  ...[["#c8372c", -5.4], ["#e3a02f", -1.8], ["#6d9a3a", 1.8], ["#8a4a86", 5.4]].flatMap(([c, x]) => [cone([x, 2, 6.2], [1.5, 1.75, 0.6], M.straw), ...range(8).map((i) => ball([x + Math.cos(i * 2.4) * 0.45 * Math.sqrt(i), 2 + Math.sin(i * 2.4) * 0.45 * Math.sqrt(i), 7.2 - i * 0.05], 0.62, M.plain(c, 0.1)))]),
  ...crate(-5, 7, 1.5, 0.2), ...sack(1, 7), ...sack(4, 6.6, 1.6),
], [0, 0], -0.3);
export const cannon = () => placed([
  rod([-3.6, 0, 4.2], [6.6, 0, 5.6], 1.35, 0.95, M.iron), rod([6.1, 0, 5.55], [6.9, 0, 5.65], 1.2, 1.2, M.iron), rod([-3.9, 0, 4.2], [-5, 0, 4], 0.55, 0.6, M.iron), rod([0, 0, 3.2], [-8.5, 0, 0.8], 0.9, 0.7, M.wood),
  ...[-1, 1].flatMap((s) => [cone([0, s * 2.6, 3.3], [3.3, 3.3, 0.38], M.paleWood, { turn: [0, 0, Math.PI / 2] }), cone([0, s * 2.6, 3.3], [3.45, 3.45, 0.2], M.iron, { turn: [0, 0, Math.PI / 2] }), cone([0, s * 2.7, 3.3], [0.8, 0.8, 0.8], M.wood, { turn: [0, 0, Math.PI / 2] })]),
  ...[[6, 6], [8, 6], [7, 7.6], [7, 6.5, 1.5]].map(([x, y, z = 0]) => ball([x - 14, y + 1, 1 + z], 1, M.iron)),
], [0, 0], 0.15);
export const cart = () => placed([
  box([0, 0, 5], [7, 4, 0.4], M.planks), ...[-1, 1].map((s) => box([0, s * 4, 6.6], [7, 0.3, 1.5], M.planks)), box([-7, 0, 6.6], [0.3, 4, 1.5], M.planks), rod([6, 2.6, 5], [15, 2, 2], 0.45, 0.4, M.wood), rod([6, -2.6, 5], [15, -2, 2], 0.45, 0.4, M.wood),
  ...[-1, 1].flatMap((s) => [cone([-1, s * 5, 3.8], [3.8, 3.8, 0.4], M.paleWood, { turn: [0, 0, Math.PI / 2] }), cone([-1, s * 5, 3.8], [3.95, 3.95, 0.2], M.iron, { turn: [0, 0, Math.PI / 2] }), cone([-1, s * 5.1, 3.8], [0.9, 0.9, 0.8], M.wood, { turn: [0, 0, Math.PI / 2] })]),
  ...range(26).map((i) => ball([-5.5 + 11 * hash(i, 1), -3 + 6 * hash(i, 2), 7.4 + 2.2 * hash(i, 3)], [2, 1.5, 1.1], M.straw, { turn: [i], lump: 0.45 })),
], [0, 0], 0.55);
export const pile = () => placed(woodpile(-6, 0, 6, 4, 6.5), [0, 0], 0.35);
export const stump = () => [cone([0, 0, 1.7], [2.5, 2.0, 1.7], M.bark, { lump: 0.4 }), cone([0, 0, 3.5], [1.85, 1.85, 0.14], M.endGrain), ...range(5).map((i) => rod([Math.cos(i * 1.3) * 1.6, Math.sin(i * 1.3) * 1.6, 1.1], [Math.cos(i * 1.3) * 3.6, Math.sin(i * 1.3) * 3.6, 0], 0.7, 0.3, M.bark))];
export const fence = () => placed([...[-9, 0, 9].map((x, i) => rod([x, 0, 0], [x + 0.2, 0, 7 + 0.7 * hash(i, 6)], 0.75, 0.65, M.wood)), ...[2.6, 5.4].flatMap((z, i) => [rod([-10, 0.6 * (i ? 1 : -1), z], [0.6, 0.5, z + 0.3], 0.5, 0.42, M.paleWood), rod([-0.6, -0.5, z + 0.1], [10, 0.6, z - 0.2], 0.48, 0.42, M.paleWood)])], [0, 0], 0);
export const fenceSide = () => placed(fence(), [0, 0], Math.PI / 2);
// Cabbages, carrots and beans on poles.
export const garden = () => range(4).flatMap((row) => { const y = -9 + row * 6; return [
  ball([0, y, -0.2], [15, 1.9, 1.0], M.plain("#5d4128"), { lump: 0.3 }),
  ...range(row === 0 ? 7 : 9).flatMap((i) => { const x = -13 + i * (row === 0 ? 4.3 : 3.2), s = 0.8 + 0.4 * hash(i, row);
    if (row === 0) return [rod([x, y, 0], [x + 0.3, y, 9], 0.22, 0.18, M.paleWood), ...range(9).map((k) => ball([x + Math.cos(k * 2.2) * 0.7, y + Math.sin(k * 2.2) * 0.7, 1 + k * 0.8], [0.85, 0.85, 0.55], M.leaves("#4d7a30", "#94b24e"), { lump: 0.3 }))];
    if (row === 2) return range(7).flatMap((k) => blade(x, y, 2.8 * s, 1.5, k * 0.9, M.leaves("#5f8d34", "#a5c050"), 0.3));
    return [ball([x, y, 1.1], [1.0 * s, 1.0 * s, 0.95 * s], M.leaves("#a3bf6a", "#cbd98c")), ...range(6).map((k) => ball([x + Math.cos(k * 1.05) * 1.15 * s, y + Math.sin(k * 1.05) * 1.15 * s, 0.9], [0.85 * s, 0.75 * s, 0.35], M.leaves(row === 1 ? "#5e8f4a" : "#6d5a86", "#9fbf6c"), { turn: [k * 1.05, -0.7, 0] }))];
  })]; });
export const jetty = () => placed([
  box([0, 0, 3.4], [5.4, 24, 0.45], M.deck), ...range(5).flatMap((i) => [-1, 1].map((s) => rod([s * 5.5, -22 + i * 11, -2], [s * 5.5, -22 + i * 11, i === 4 || i === 2 ? 8.2 : 5], 0.95, 0.85, M.bark))),
  ...crate(-2.6, 15, 1.8, 0.2, 3.8), ...placed(barrel(2.6, 9, 1.7), [0, 0, 3.8]), ...placed(sack(-2.8, 10, 1.7), [0, 0, 3.8]), ...[2, 4].map((i) => cone([5.5, -22 + i * 11, 6.4], [1.15, 1.15, 0.5], linen)),
], [0, 0], -0.12);
export const boat = () => {
  const rib = (x, w) => [-1, 1].map((s) => [x, s * w, 3.6 + 0.012 * x * x]);
  const spots = [[-10, 2.4], [-6, 3.7], [-1, 4.2], [4, 3.7], [8.5, 2.2], [12, 0.2]].map(([x, w]) => rib(x, w));
  const side = [0, 1].flatMap((s) => spots.slice(1).flatMap((_, i) => [0, 1, 2].map((k) => rod(add(spots[i][s], [0, (s ? -1 : 1) * k * 0.55, -k * 1.15]), add(spots[i + 1][s], [i === 4 ? -k * 0.8 : 0, (s ? -1 : 1) * k * 0.45, -k * 1.15]), 0.68, 0.68, k ? M.paleWood : M.cloth))));
  return placed([...side, rod(spots[0][0], spots[0][1], 0.6, 0.6, M.paleWood), rod(add(spots[0][0], [0.2, 0.4, -1.4]), add(spots[0][1], [0.2, -0.4, -1.4]), 0.75, 0.75, M.paleWood), box([0, 0, 0.8], [9, 2.4, 0.4], M.wood), box([-4.5, 0, 2.9], [1.1, 3.9, 0.3], M.paleWood), box([2.5, 0, 2.9], [1.1, 3.9, 0.3], M.paleWood), rod([-8, 1.4, 3.6], [6, -1.2, 3.7], 0.3, 0.3, M.paleWood), ball([6.6, -1.3, 3.7], [1.8, 0.8, 0.25], M.paleWood), ...sack(6, 0.6, 1.4)], [0, 0], 0.35);
};

// ---- Plants and rocks

const trunk = (high, r, seed, m = M.bark) => [
  rod([0, 0, 0], [0.8 * (hash(seed, 1) - 0.5), 0, high], r, r * 0.62, m, { lump: 0.35 }), ...range(5).map((i) => rod([0, 0, 1], [Math.cos(i * 1.3 + seed) * r * 1.9, Math.sin(i * 1.3 + seed) * r * 1.9, -0.2], r * 0.55, r * 0.25, m, { lump: 0.2 })),
];
// Single leaves that lie on uneven clumps, so that the tree has no round balls.
function foliage(clumps, per, size, material, seed) {
  return clumps.flatMap(([x, y, z, r], c) => {
    const n = Math.round(per * r * r);
    return [ball([x, y, z - r * 0.1], [r * 0.72, r * 0.72, r * 0.6], M.leaves("#2b4320", "#36521f"), { lump: r * 0.3 }), ...range(n).map((i) => {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + c, k = Math.sqrt(1 - h * h), d = [Math.cos(a) * k, Math.sin(a) * k, h], s = size * (0.7 + 0.7 * hash(seed + c, i));
      // Bays and tufts: how far out the leaves are changes slowly around the clump.
      const out = r * (0.62 + 0.72 * noise(d[0] * 1.7 + x, d[1] * 1.7 + y, d[2] * 1.7 + z) + 0.16 * (hash(seed + c, i, 2) - 0.5));
      return ball([x + d[0] * out, y + d[1] * out, z + d[2] * out * 0.8], [s, s * 0.66, s * 0.3], material, { lump: s * 0.25, turn: [a + 1.4 * (hash(i, seed, 3) - 0.5), k * 0.9 + 1.1 * (hash(i, seed, 4) - 0.5), 1.2 * (hash(i, seed, 5) - 0.5)] });
    })];
  });
}
export function oak(seed, [color, tip]) {
  const clumps = range(13).map((i) => {
    const a = i * 2.4 + seed * 1.9, ring = i < 1 ? 0 : i < 5 ? 1 : 2, far = [0, 5.2, 10][ring] + 2.6 * hash(seed, i, 4);
    return [Math.cos(a) * far, Math.sin(a) * far * 0.95, [31, 26.5, 18.5][ring] + 5 * hash(seed, i, 5), [6.4, 6, 4.4][ring] + 1.8 * hash(seed, i, 6)];
  });
  return [...trunk(18, 2.0, seed), ...clumps.slice(1, 9).map(([x, y, z]) => rod([0, 0, 12 + (z > 24 ? 3 : 0)], [x * 0.75, y * 0.75, z - 1.5], 1.0, 0.45, M.bark, { lump: 0.2 })), ...foliage(clumps, 3.1, 1.25, M.leaves(color, tip, 0.6), seed)];
}
export function birch(seed) {
  const clumps = range(7).map((i) => { const a = i * 2.2 + seed, far = i % 3 ? 3.6 : 1; return [Math.cos(a) * far, Math.sin(a) * far, 18 + i * 3, 4.6 - i * 0.24]; });
  return [...trunk(24, 1.05, seed, M.birch), ...clumps.slice(0, 5).map(([x, y, z]) => rod([0, 0, z - 6], [x, y, z], 0.45, 0.25, M.birch)), ...foliage(clumps, 3.2, 0.95, M.leaves("#7f9a3a", "#d4cf62"), seed)];
}
export function pine(seed, high) {
  const green = M.leaves(["#33582f", "#3c6236"][seed % 2], "#7f9c4c", 0.5), out = [...trunk(high * 0.92, 1.35, seed)];
  for (let level = 0; level < 13; level++) {
    const t = level / 12, z = high * (0.2 + 0.74 * t), long = high * 0.25 * (1 - t) ** 0.85 + 1.1, n = Math.round(12 - 7 * t);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + level * 0.7 + 0.35 * hash(seed, level, i), l = long * (0.82 + 0.34 * hash(level, i, seed)), dip = 0.36 + 0.18 * hash(i, level, 3);
      const at = (k) => [Math.cos(a) * l * k, Math.sin(a) * l * k, z - Math.sin(dip) * l * k];
      out.push(ball(at(0.42), [l * 0.5, Math.max(0.9, l * 0.25), 0.95], green, { turn: [a, dip, 0], lump: 0.6 }), ball(at(0.86), [l * 0.27, Math.max(0.6, l * 0.16), 0.65], green, { turn: [a, dip * 0.4, 0], lump: 0.45 }));
    }
  }
  return [...out, cone([0, 0, high * 0.97], [1.1, 0.1, 2.4], green, { lump: 0.3 })];
}
export function bush(seed, fruit) {
  const clumps = range(5).map((i) => [Math.cos(i * 1.5 + seed) * (i ? 3.6 : 0), Math.sin(i * 1.5 + seed) * (i ? 3 : 0), 2.8 + (i ? 0 : 2), 3.1 + 0.8 * hash(seed, i)]);
  const out = foliage(clumps, 4.2, 0.95, M.leaves("#48702f", "#93b04c"), seed);
  return fruit ? [...out, ...range(34).map((i) => { const [x, y, z, r] = clumps[i % 5], a = i * 2.4, h = 0.1 + 0.85 * hash(i, seed, 8), k = Math.sqrt(1 - h * h); return ball([x + Math.cos(a) * k * r * 1.12, y + Math.sin(a) * k * r * 1.12, z + h * r * 0.95], 0.55, M.plain(fruit, 0.35)); })] : out;
}
export function rocks(seed, count, size, moss) {
  return range(count).flatMap((i) => {
    const s = size * (i ? 0.38 + 0.42 * hash(seed, i, 1) : 1), a = i * 2.4 + seed, far = i ? size * (0.85 + 0.5 * hash(seed, i, 2)) : 0;
    const at = [Math.cos(a) * far * 1.25, Math.sin(a) * far, s * 0.3];
    // Turned boxes that flow together give flat sides and worn edges.
    return range(3).map((k) => box(add(at, [s * 0.34 * (hash(seed + i, k, 3) - 0.5) * 2, s * 0.3 * (hash(seed + i, k, 4) - 0.5) * 2, k ? -s * 0.12 * k : 0]),
      [s * 0.44, s * 0.36, s * (0.5 - 0.09 * k)], M.rock(["#a8a194", "#9a9284", "#b0a797"][k], moss), { turn: [i * 1.7 + k * 1.1 + seed, 0.5 * (hash(seed + i, k, 5) - 0.5) * 2, 0.5 * (hash(seed + i, k, 6) - 0.5) * 2], round: s * 0.13, melt: s * 0.06 }));
  });
}
// Rocks that cover `columns` by `rows` cells of the map, 10 units each on the screen.
export function boulders(columns, rows) {
  const w = columns * 5, h = (rows * 5) / DOWN, seed = columns * 7 + rows, across = Math.max(2, Math.round(columns * 0.8)), down = Math.max(2, Math.round(rows * 0.95)), out = [];
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
    const u = ((i + 0.5) / across) * 2 - 1, v = ((j + 0.5) / down) * 2 - 1, edge = Math.max(Math.abs(u), Math.abs(v)), s = 7.4 + 3.4 * (1 - edge) + 2.4 * hash(i, j, seed);
    const x = u * (w - 0.5) + 1.6 * (hash(i, j, seed + 1) - 0.5), y = v * (h - 0.5) + 2 * (hash(i, j, seed + 2) - 0.5);
    out.push(...placed(rocks(seed * 3 + i * 5 + j * 11, 1, s, 0.75), [x * (1 - 3.4 / w), y * (1 - 3.6 / h)]));
  }
  // Small stones and grass in the gaps.
  for (let i = 0; i < columns * rows; i++) { const x = (hash(i, seed, 1) * 2 - 1) * w * 0.95, y = (hash(i, seed, 2) * 2 - 1) * h * 0.95; out.push(...placed(i % 3 ? rocks(seed + i, 1, 2.6 + 2 * hash(i, 5), 0.5) : tuft(i % 2 ? 0 : 4), [x, y])); }
  return out;
}
export const gold = () => {
  const stone = rocks(5, 5, 6.4, 0.2);
  return [...stone, ...range(46).map((i) => { const o = stone[(i * 3) % stone.length], h = 0.15 + 0.8 * hash(i, 6), a = i * 2.4, k = Math.sqrt(1 - h * h), r = Math.max(...o.size) + o.round; return box([o.at[0] + Math.cos(a) * k * r, o.at[1] + Math.sin(a) * k * r, o.at[2] + h * r * 0.9], [0.62, 0.5, 0.55].map((v) => v * (0.7 + 0.8 * hash(i, 9))), M.nugget, { turn: [i, i * 0.7, 0], round: 0.12 }); })];
};
export function tuft(seed) {
  const m = M.leaves(["#6c8a35", "#7f9440", "#5c7d30", "#8f9648"][seed % 4], "#c3c86a", 0.4), petals = [null, "#f3efe2", "#f2cb45", "#d9647c", null, "#8f7fd0"][seed];
  return [...range(16).flatMap((i) => { const a = i * 2.4, r = 0.42 * Math.sqrt(i); return blade(Math.cos(a) * r, Math.sin(a) * r, 2.1 + 1.9 * hash(seed, i), 0.7 + 1.2 * hash(seed, i, 2), a, m); }),
    ...(petals ? range(6).flatMap((i) => { const a = i * 2.4 + 1, r = 0.8 * Math.sqrt(i + 0.6), z = 3 + 1.3 * hash(seed, i, 5), at = [Math.cos(a) * r, Math.sin(a) * r, z]; return [rod([at[0], at[1], 0], at, 0.14, 0.12, m), ball(at, [0.6, 0.6, 0.35], M.plain(petals)), ball(add(at, [0, 0.1, 0.3]), 0.25, M.nugget)]; }) : [])];
}
export const reeds = (seed) => range(20).flatMap((i) => { const a = i * 2.4 + seed, r = 0.8 * Math.sqrt(i), h = 7 + 5 * hash(seed, i), at = [Math.cos(a) * r * 1.4, Math.sin(a) * r * 0.8]; return [...blade(at[0], at[1], h, 1.6, a, M.leaves("#6b8238", "#bcc06a"), 0.28), ...(i % 4 ? [] : [rod([at[0], at[1], h * 0.9], [at[0], at[1], h * 0.9 + 2.4], 0.52, 0.45, M.plain("#6b4124"))])]; });
export const pebbles = (seed) => range(7).map((i) => ball([Math.cos(i * 2.4 + seed) * 1.5 * Math.sqrt(i), Math.sin(i * 2.4 + seed) * 1.5 * Math.sqrt(i), 0.15], [0.9, 0.75, 0.55].map((v) => v * (0.5 + 0.8 * hash(seed, i))), M.rock("#a89f8e", 0.2), { turn: [i] }));

// ---- What settlers gather. Each covers 2 by 2 cells of the map.

export const LEAVES = [["#4a7030", "#a9bc52"], ["#5a7d32", "#b8bf58"], ["#a85a24", "#e8a83e"]];
export const grove = (k) => [
  () => [...placed(oak(1, LEAVES[0]), [-5, -6], 0, 0.86), ...placed(pine(1, 42), [6.5, 1], 0, 0.9), ...placed(bush(3), [-3, 10], 0, 0.8)],
  () => [...placed(pine(2, 44), [-6, -7], 0, 0.92), ...placed(pine(3, 36), [5.5, -2], 1, 0.92), ...placed(pine(4, 30), [-2, 9], 2, 0.9)],
  () => [...placed(oak(2, LEAVES[1]), [5, -7], 0, 0.84), ...placed(birch(3), [-6.5, 4], 0, 0.86), ...placed(bush(5), [6, 9], 0, 0.75)],
  () => [...placed(oak(3, LEAVES[2]), [-4.5, -8], 0, 0.8), ...placed(oak(4, LEAVES[0]), [5.5, 5], 0, 0.72), ...placed(pebbles(1), [-7, 9])],
][k]();
export const berries = (k) => [[-5.5, -7, 1.0], [5.5, -5, 0.95], [-4.5, 7, 0.9], [6, 8, 1.0]].flatMap(([x, y, size], i) => placed(bush(2 + i + k * 4, "#c62548"), [x, y], i, size * 0.92));
export const ore = () => [...placed(gold(), [-1, -3], 0, 0.82), ...placed(gold(), [2, 8], 2.4, 0.6)];
