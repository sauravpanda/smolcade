// The things of Smolony, built from shapes. People look along +x and are 17 units tall.
// Buildings look along +y, towards the viewer, before they are turned.
import { ball, box, cone, gable, hash, placed, rod, sheet, spire } from "./render.mjs";
import * as M from "./materials.mjs";

const between = (seed, i, low, high) => low + (high - low) * hash(seed, i, 77);
const range = (n) => Array.from({ length: n }, (_, i) => i);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const TAU = Math.PI * 2;

// ---- People

const shirt = M.plain("#ece2c8"), hair = M.plain("#5a3820"), black = M.plain("#2a2422", 0.1), linen = M.plain("#d9cba8");
const breeches = M.plain("#e2d8bd"), brown = M.plain("#75543a"), stocking = M.plain("#cfc3a6"), hatFelt = M.plain("#26211f", 0.05), red = M.plain("#b02c2c");
const eye = M.plain("#2b1d15");

// The joint between two bones of length `l`, bent towards `way`.
function joint(a, b, l, way) {
  const d = b.map((v, i) => v - a[i]), dd = d.reduce((s, v) => s + v * v, 0) || 1e-6;
  const k = way.reduce((s, v, i) => s + v * d[i], 0) / dd, side = way.map((v, i) => v - d[i] * k), n = Math.hypot(...side) || 1;
  const h = Math.sqrt(Math.max(0.02, l * l - dd / 4));
  return a.map((v, i) => v + d[i] / 2 + (side[i] / n) * h);
}
export const WALK = 8, STRIDE = 2.5; // steps of the walk, and how far a foot goes forward
function foot(phase) {
  phase -= Math.floor(phase);
  if (phase < 0.5) return [STRIDE * (1 - 4 * phase), Math.max(0, phase - 0.36) * 4];
  const t = (phase - 0.5) * 2;
  return [STRIDE * (2 * t * t * (3 - 2 * t) - 1), 0.55 + 1.5 * Math.sin(Math.PI * t) - 0.55 * t];
}
// `feet`: [x, lift] of the left and right foot.
const legs = (feet, high, thigh, shin, shoe) => [1, -1].flatMap((side, i) => {
  const [x, lift] = feet[i], hip = [0, side * 0.95, high], heel = [x, side * 1.1, 1.0 + lift];
  const knee = joint(hip, heel, 3.35, [1, side * 0.1, 0]), toe = [heel[0] + 1.5, heel[1] + side * 0.2, 0.55 + lift * (x < 0 ? 0.35 : 1)];
  return [rod(hip, knee, 1.2, 0.95, thigh), rod(knee, heel, 0.9, 0.62, shin), rod(add(heel, [-0.2, 0, -0.35]), toe, 0.72, 0.58, shoe)];
});
const arm = (side, hand, sleeve, cuff, high = 0) => {
  const shoulder = [0, side * 2.0, 11.4 + high], elbow = joint(shoulder, hand, 2.75, [-0.8, side * 0.7, -0.6]);
  return [rod(shoulder, elbow, 0.86, 0.74, sleeve, { melt: 0.5 }), rod(elbow, hand, 0.74, 0.62, sleeve, { melt: 0.5 }), rod(add(hand, add(elbow, hand, -1), 0.3), add(hand, add(elbow, hand, -1), 0.12), 0.86, 0.86, cuff), ball(hand, 0.74, M.skin)];
};
const head = (locks = hair) => [
  ball([0.25, 0, 14.1], [1.55, 1.42, 1.72], M.skin), ball([-0.32, 0, 14.4], [1.55, 1.58, 1.6], locks), rod([0, 0, 11.6], [0.1, 0, 13.2], 0.8, 0.8, M.skin),
  ball([1.78, 0, 13.95], [0.32, 0.26, 0.36], M.skin), ball([1.6, 0.52, 14.3], 0.2, eye), ball([1.6, -0.52, 14.3], 0.2, eye),
];
const raised = (shapes, z) => (z ? placed(shapes, [0, 0, z]) : shapes);
const STAND = { feet: [[0.4, 0], [-0.4, 0]], swing: 0, bob: 0 };
// The picture after the steps stands still.
const walking = (k) => (k === WALK ? STAND : { feet: [foot(k / WALK), foot(k / WALK + 0.5)], swing: Math.cos((k / WALK) * TAU), bob: -0.3 * Math.cos((k / WALK) * 2 * TAU) - 0.1 });

const lace = M.plain("#cdb886");
function tricorne() {
  const corner = (k, r, z) => [Math.cos(k * TAU / 3) * r + 0.1, Math.sin(k * TAU / 3) * r, z];
  return [
    ball([0.05, 0, 15.9], [1.6, 1.5, 1.15], hatFelt), ball([0.1, 0, 15.45], [2.2, 2.0, 0.35], hatFelt),
    ...range(3).flatMap((k) => [rod(corner(k, 2.55, 15.55), corner(k + 1, 2.55, 15.55), 0.5, 0.5, hatFelt), rod(corner(k, 2.5, 15.95), corner(k + 1, 2.5, 15.95), 0.42, 0.42, hatFelt), rod(corner(k, 2.5, 16.35), corner(k + 1, 2.5, 16.35), 0.11, 0.11, lace)]),
    ball([1.2, 1.75, 16.2], 0.5, M.cloth), rod([1.2, 1.75, 16.3], [0.5, 1.9, 17.9], 0.22, 0.4, shirt),
  ];
}
// A musket from the butt towards the muzzle.
function musket(butt, way, length = 11.5) {
  const l = Math.hypot(...way), d = way.map((v) => v / l), at = (t) => add(butt, d, t);
  return [rod(at(0), at(2.6), 0.66, 0.42, M.wood), rod(at(2.4), at(8.4), 0.4, 0.34, M.wood), rod(add(at(2.8), [0, 0, 0.24]), add(at(length - 1.4), [0, 0, 0.24]), 0.25, 0.21, M.steel), rod(add(at(length - 1.6), [0, 0, 0.1]), add(at(length + 1.6), [0, 0, 0.1]), 0.18, 0.05, M.steel), ball(add(at(3), [0, 0, 0.3]), 0.36, M.brass)];
}

export const FIRE = 6, FALL = 7;
function soldier({ feet, bob }, hands, gun, lean = 0) {
  const top = [
    ball([0.05, 0, 9.7], [1.65, 2.2, 2.9], M.coat, { melt: 0.5 }), cone([-0.1, 0, 6.5], [2.35, 1.75, 1.35], M.cloth, { melt: 0.5, round: 0.15 }),
    cone([0, 0, 7.75], [1.98, 1.98, 0.26], M.leather), ball([1.9, 0, 7.75], [0.2, 0.42, 0.42], M.brass),
    rod([-1.0, 0.8, 6.3], [-1.9, 0.95, 4.2], 0.85, 0.7, M.cloth, { melt: 0.5 }), rod([-1.0, -0.8, 6.3], [-1.9, -0.95, 4.2], 0.85, 0.7, M.cloth, { melt: 0.5 }),
    ball([1.15, 0, 11.7], [0.72, 0.62, 0.8], shirt), ball([0, 2.15, 11.7], [0.95, 0.8, 0.4], M.brass), ball([0, -2.15, 11.7], [0.95, 0.8, 0.4], M.brass),
    box([-2.05, 0, 9.8], [0.75, 1.45, 1.5], M.leather, { round: 0.25 }), rod([-2.1, -1.5, 11.7], [-2.1, 1.5, 11.7], 0.72, 0.72, linen), box([-0.6, -2.35, 6.9], [0.75, 0.35, 0.7], black, { round: 0.12 }),
    ...head(M.plain("#e4dcc8")), rod([-1.6, 0, 13.8], [-2.3, 0, 12], 0.5, 0.25, M.plain("#e4dcc8")), ...tricorne(),
    ...hands.flatMap((hand, i) => arm(i ? -1 : 1, hand, M.cloth, shirt)), ...gun,
  ];
  return [...legs(feet, 6.9 + bob, breeches, black, black), ...(lean ? placed(top, [Math.sin(-lean) * 6.5, 0, bob + 6.5 * (1 - Math.cos(lean))], [0, lean, 0]) : raised(top, bob))];
}
export const musketeer = {
  walk: (k) => { const w = walking(k), s = w.swing; return soldier(w, [[2.2, 2.5, 8.2], [0.6 + s * 2.3, -2.5, 7.4 + Math.abs(s) * 0.5]], musket([2.5, 2.6, 7.0], [-1.0, 0.6, 9.4]), 0.04); },
  // Lifts the musket, aims, shoots, and loads it again.
  fire: (k) => {
    const stance = { feet: [[2.0, 0], [-1.8, 0.1]], bob: -0.35 };
    return [
      () => soldier(stance, [[1.5, 1.6, 9.2], [2.6, -0.2, 11]], musket([0.4, 1.8, 7.6], [6, -2.4, 7])),
      () => soldier(stance, [[1.9, 1.5, 11.3], [4.0, 0.3, 11.4]], musket([-0.3, 1.5, 11.6], [10, -0.6, 0.35])),
      () => soldier(stance, [[1.2, 1.7, 11.5], [3.2, 0.3, 11.8]], musket([-1.1, 1.6, 11.6], [10, -0.6, 1.2]), -0.12),
      () => soldier(stance, [[1.6, 1.5, 9.6], [3.0, -0.4, 10.2]], musket([0.2, 1.7, 8.4], [8, -1.6, 5])),
      () => soldier(stance, [[2.3, 0.9, 8.6], [2.4, -0.5, 13.4]], [...musket([2.4, 0.7, 0.9], [0.8, -0.6, 11]), rod([2.8, -0.2, 11.8], [2.6, -0.4, 16.5], 0.14, 0.14, M.steel)]),
      () => soldier(stance, [[2.3, 0.9, 8.6], [2.6, -0.3, 11.2]], [...musket([2.4, 0.7, 0.9], [0.8, -0.6, 11]), rod([2.8, -0.2, 10.8], [2.7, -0.3, 13.6], 0.14, 0.14, M.steel)]),
    ][k]();
  },
  // Falls on the back. The last pictures fade away.
  fall: (k) => {
    const t = [0.12, 0.38, 0.8, 1.25, 1.47, 1.47, 1.47][k], down = Math.min(1, t / 1.47);
    const body = soldier({ feet: [[0.8 + down * 1.4, down * 0.4], [-0.7 + down * 1.8, down * 1.2]], bob: -0.2 }, [[1.6 - down * 1.4, 3.6 + down * 1.4, 11.5 + down * 1.6], [1.8 - down * 1.2, -3.8 - down, 11 + down]], k < 2 ? musket([2.4, 2.6, 8], [4, 2, 6]) : []);
    const gun = k < 2 ? [] : musket([2 + k * 0.3, 5.5, Math.max(0.6, 4.5 - k * 1.6)], [9, 3, k === 2 ? 4 : 0]);
    return [...placed(body, [-1.5 * down, 0, 1.3 * down], [0, -t, 0]), ...gun];
  },
  fade: (k) => [1, 1, 1, 1, 1, 0.66, 0.33][k],
};

const strawHat = [cone([0.05, 0, 15.35], [3.35, 2.9, 0.2], M.straw, { round: 0.1 }), ball([0, 0, 15.9], [1.6, 1.55, 1.35], M.straw), cone([0, 0, 15.75], [1.68, 1.62, 0.26], M.cloth)];
function man({ feet, bob }, hands, tool, lean = 0) {
  const top = [
    ball([0.05, 0, 9.7], [1.6, 2.1, 2.9], M.cloth, { melt: 0.5 }), ball([0.7, 0, 9.9], [1.2, 0.85, 2.6], shirt), cone([0, 0, 6.9], [1.9, 1.75, 0.9], brown, { melt: 0.5 }), cone([0, 0, 7.7], [1.92, 1.92, 0.25], M.leather),
    ...head(), ball([1.0, 0, 13.0], [0.9, 1.0, 0.8], hair), ...strawHat, ball([0.2, 0, 12], [1.3, 1.3, 0.5], red),
    ...hands.flatMap((hand, i) => arm(i ? -1 : 1, hand, shirt, linen)), ...tool,
  ];
  return [...legs(feet, 6.9 + bob, brown, stocking, M.leather), ...(lean ? placed(top, [0, 0, bob], [0, lean, 0]) : raised(top, bob))];
}
const axe = (hand, end) => { const d = end.map((v, i) => v - hand[i]), l = Math.hypot(...d), u = d.map((v) => v / l); return [rod(add(hand, u, -1.6), end, 0.27, 0.27, M.paleWood), box(add(end, [u[2] * 0.9, 0, -u[0] * 0.9]), [0.75, 0.18, 1.0], M.steel, { turn: [0, Math.atan2(u[0], u[2]), 0], round: 0.08 })]; };
export const CHOP = 6;
export const settler = {
  walk: (k) => { const w = walking(k), s = w.swing; return man(w, [[1.9, 2.0, 8.9], [0.5 + s * 2.4, -2.5, 7.5 + Math.abs(s) * 0.5]], axe([1.9, 2.0, 8.9], [-2.6, 2.7, 15.2]), 0.04); },
  chop: (k) => {
    const a = [1.75, 2.35, 2.0, 0.75, -0.2, 0.35][k], reach = 3.9, hand = [Math.cos(a * 0.75) * reach + 0.3, 0.2, 10.9 + Math.sin(a * 0.75) * reach];
    const end = add(hand, [Math.cos(a), 0, Math.sin(a)], 5.6);
    return man({ feet: [[2.0, 0], [-1.7, 0]], bob: k === 4 ? -0.7 : -0.3 }, [add(hand, [0, 0.45, 0]), add(hand, [-Math.cos(a) * 1.2, -0.45, -Math.sin(a) * 1.2])], axe(hand, end), [-0.05, -0.12, -0.06, 0.14, 0.26, 0.12][k]);
  },
};
export const woman = {
  walk: (k) => {
    const w = walking(k), s = w.swing, blonde = M.plain("#a8743a");
    return [
      ...legs(w.feet, 6.4 + w.bob, stocking, stocking, black),
      ...placed([
        cone([-0.1 + s * 0.12, s * 0.15, 4.7], [3.2, 1.45, 3.4], M.cloth, { melt: 0.6, round: 0.2 }), cone([0.75, 0, 4.9], [2.65, 1.2, 3.0], shirt, { round: 0.1 }),
        ball([0, 0, 9.8], [1.45, 1.85, 2.5], M.cloth, { melt: 0.5 }), ball([0.6, 0, 10.9], [1.15, 1.5, 1.2], shirt), cone([0, 0, 8], [1.6, 1.55, 0.3], shirt),
        ...head(blonde), ball([-0.75, 0, 15.1], [1.45, 1.5, 1.25], M.white), cone([-0.35, 0, 14.9], [1.75, 1.6, 0.3], M.white, { turn: [0, -0.3, 0] }), ball([-1.75, 0, 13.4], [0.8, 0.9, 1], blonde),
        ...arm(1, [1.9, 2.3, 8.6], M.darkCloth, shirt), ...arm(-1, [0.5 - s * 2.0, -2.4, 7.5], M.darkCloth, shirt), ball([-0.3, 0, 11.6], [1.35, 2.0, 0.75], red),
        cone([2.0, 3.0, 7.3], [1.35, 1.75, 0.9], M.straw), rod([2, 1.6, 8.2], [2, 3, 10], 0.16, 0.16, M.leather), rod([2, 3, 10], [2, 4.4, 8.2], 0.16, 0.16, M.leather),
        ...range(7).map((i) => ball([2 + Math.cos(i * 2.4) * 0.38 * Math.sqrt(i), 3 + Math.sin(i * 2.4) * 0.38 * Math.sqrt(i), 8.35], 0.52, i % 3 ? red : M.plain("#d8902c"))),
      ], [0, 0, w.bob]),
    ];
  },
};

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

export function house() {
  const [a, b, z] = [15, 10.5, 18];
  return placed([
    box([0, 0, 0.9], [a + 0.8, b + 0.8, 0.9], M.stones), box([0, 0, z / 2], [a, b, z / 2], M.clapboard), ...roofed(a, b, z, 14, 2.2, M.roof, M.clapboard),
    ...[-1, 1].flatMap((s) => [-1, 1].map((t) => box([s * a, t * b, z / 2], [0.55, 0.55, z / 2], M.white))),
    ...chimney(17, 0, 0, 38.5, 2.4), box([17, 0, 6], [2.7, 4.2, 6], M.brick), spire([17, 0, 12], [2.7, 4.2, 4], M.brick),
    ...door(-1.5, b), box([-1.5, b + 2.4, 0.6], [4.2, 2.3, 0.6], M.stones), box([-1.5, b + 3.8, 0.25], [4.8, 2.6, 0.3], M.stones),
    ...placed([gable([0, 0, 0], [3.2, 5.0, 2.6], M.roof, { shell: 0.7 })], [-1.5, b + 2, 14.2], Math.PI / 2), ...[-5.5, 2.5].map((x) => rod([x, b + 4.4, 0.6], [x, b + 4.4, 15], 0.42, 0.38, M.white)),
    ...pane(-10, b, 8.6), ...pane(8.4, b, 8.6), ...[-10, 8.4].flatMap((x) => [box([x, b + 0.9, 4.3], [2.4, 0.8, 0.7], M.wood), ...range(7).map((i) => ball([x - 2 + i * 0.66, b + 1 + 0.4 * hash(i, 3), 5.4 + 0.5 * hash(i, 5)], 0.62, i % 2 ? M.leaves("#4c7a34", "#8bb04a") : M.plain(["#d8482f", "#f0cf57", "#e88aa8"][i % 3])))]),
    ...onEnd([...pane(-6.4, 0, 8.6, 1.4, 2.2), ...pane(6.4, 0, 8.6, 1.4, 2.2)], a, 1),
    ...barrel(-13, b + 3.4, 1.9), ...crate(-9, b + 4.4, 1.5, 0.5), ...sack(7, b + 2.6), ...sack(10, b + 3.4, 1.6),
  ], [0, 0], TURN);
}

export function cabin() {
  const [a, b, z] = [14, 9.5, 17];
  return placed([
    box([0, 0, 0.8], [a + 0.6, b + 0.6, 0.8], M.stones), box([0, 0, z / 2], [a, b, z / 2], M.logs), ...roofed(a, b, z, 13, 2, M.shakes, M.barnboard),
    ...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => range(8).map((i) => rod([s * a, t * (b + 1.7), 1.6 + i * 2.1], [s * a, t * b, 1.6 + i * 2.1], 0.9, 0.9, M.bark)))),
    box([-15.4, -2, 7], [2.6, 4, 7], M.stones), spire([-15.4, -2, 14], [2.6, 4, 4], M.stones), box([-15.4, -2, 25], [1.9, 1.9, 10], M.stones), box([-15.4, -2, 35], [2.3, 2.3, 0.5], M.stones), box([-15.4, -2, 35.6], [1, 1, 0.2], M.dark),
    ...door(3.4, b, 2.5, 6), box([3.4, b + 2, 0.5], [3.8, 2, 0.5], M.stones), ...pane(-6.6, b, 8, 1.8, 2.2), box([10, b + 0.4, 8.5], [1.7, 0.2, 3.6], M.banner),
    ...onEnd([...pane(5.4, 0, 8, 1.4, 1.9)], a, -1),
    ...woodpile(-12, b + 5, 5, 3, 3), ...barrel(12, b + 3, 1.8),
  ], [0, 0], -TURN);
}

export function town() {
  const [a, b, z] = [31, 15, 25], windows = [-24.5, -15, 15, 24.5];
  const corner = (x, y) => range(8).map((i) => box([x, y, 2 + i * 3.1], [i % 2 ? 1.3 : 1.9, i % 2 ? 1.9 : 1.3, 1.35], M.white, { round: 0.08 }));
  const belfry = [
    box([0, 0, 45], [6.6, 6.6, 9], M.clapboard), box([0, 0, 54.3], [7.6, 7.6, 0.7], M.white), box([0, 0, 36], [7, 7, 1], M.white),
    ...[0, 1, 2, 3].flatMap((k) => placed([box([0, 6.6, 48.6], [2.7, 0.4, 2.7], M.white, { round: 0.1 }), ball([0, 6.95, 48.6], [2.15, 0.4, 2.15], M.clock), box([0, 6.65, 41], [1.5, 0.3, 2], M.dark)], [0, 0], (k * Math.PI) / 2)),
    ...[-1, 1].flatMap((s) => [-1, 1].map((t) => rod([s * 5.4, t * 5.4, 54], [s * 5.4, t * 5.4, 62], 0.85, 0.75, M.white))), ball([0, 0, 58.4], [2.2, 2.2, 2.4], M.brass), cone([0, 0, 56.3], [2.9, 2.2, 0.7], M.brass),
    box([0, 0, 62.4], [7.2, 7.2, 0.7], M.white), spire([0, 0, 63], [7.6, 7.6, 16], M.roof), rod([0, 0, 78], [0, 0, 84], 0.3, 0.2, M.iron), ball([0, 0, 80], 0.9, M.brass), rod([-2.4, 0, 82.4], [2.4, 0, 82.4], 0.24, 0.24, M.brass),
  ];
  return placed([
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
    ...barrel(-27, b + 4), ...barrel(-22.6, b + 5.4), ...crate(26, b + 4.6, 2.2, 0.3), ...crate(21.4, b + 5, 1.7, 0.8), ...crate(25.6, b + 4.4, 1.5, 0.7, 4.4),
  ], [0, 0], TURN);
}

export function blockhouse() {
  const loops = (y, z, xs) => xs.flatMap((x) => [box([x, y, z], [0.95, 0.4, 1.5], M.wood), box([x, y + 0.2, z], [0.5, 0.4, 1.05], M.dark)]);
  return placed([
    box([0, 0, 7.5], [15, 15, 7.5], M.stones), box([0, 0, 15.4], [18.6, 18.6, 0.7], M.wood), box([0, 0, 22], [18, 18, 6.4], M.logs), spire([0, 0, 28.4], [20, 20, 19], M.roof),
    ...range(6).flatMap((i) => [rod([-15 + i * 6, 14.6, 11.4], [-15 + i * 6, 18.4, 14.8], 0.6, 0.6, M.wood), rod([14.6, -15 + i * 6, 11.4], [18.4, -15 + i * 6, 14.8], 0.6, 0.6, M.wood)]),
    ...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => range(6).map((i) => rod([s * 18, t * 19.8, 16.8 + i * 2.1], [s * 18, t * 18, 16.8 + i * 2.1], 0.9, 0.9, M.bark)))),
    ...door(0, 15, 3.2, 6.8), box([0, 17.4, 0.6], [4.6, 2.4, 0.6], M.stones), ...loops(15, 8, [-9.6, 9.6]), ...loops(18.6, 22.6, [-12.6, -4.2, 4.2, 12.6]), ...onEnd([...loops(0, 8, [-9, 0, 9]), ...loops(3.6, 22.6, [-12.6, -4.2, 4.2, 12.6])], 15, 1),
    box([0, 18.95, 22], [2.0, 0.2, 5], M.banner), ball([0, 0, 47.6], 0.9, M.brass),
    ...barrel(-11.4, 19.4), ...barrel(-7, 20.4, 1.9), ...range(4).map((i) => rod([9 + i * 1.1, 21.4, 0.3], [8.6 + i * 1.3, 16.4, 11.5], 0.28, 0.2, M.wood)), rod([8, 17, 7], [14.4, 17, 7], 0.35, 0.35, M.wood),
  ], [0, 0], TURN);
}

// A wall of pointed logs, `long` units to both sides.
export const palisade = (long, turn) => placed([
  ...range(Math.round(long)).map((i) => { const x = -long + 1 + i * 2, h = 13 + 1.6 * hash(i, 41); return rod([x, 0, 0], [x + 0.3 * (hash(i, 42) - 0.5), 0, h], 1.08, 1.0, M.bark); }),
  ...range(Math.round(long)).map((i) => { const x = -long + 1 + i * 2, h = 13 + 1.6 * hash(i, 41); return cone([x + 0.3 * (hash(i, 42) - 0.5), 0, h + 1.4], [1.0, 0.08, 1.5], M.paleWood); }),
  rod([-long, 1.1, 4], [long, 1.1, 4], 0.45, 0.45, M.wood), rod([-long, 1.1, 10], [long, 1.1, 10], 0.45, 0.45, M.wood),
], [0, 0], turn);

export function mill() {
  return placed([
    cone([0, 0, 1.2], [13.2, 13, 1.2], M.stones), cone([0, 0, 18], [11.8, 8.2, 17], M.tower), cone([0, 0, 35.2], [9, 9, 0.7], M.wood), cone([0, 0, 40.6], [8.8, 1.2, 5.4], M.roof), ball([0, 0, 46.4], 0.9, M.brass),
    ...door(0, 11.6, 2.6, 6.2), box([0, 13.6, 0.5], [3.8, 2.2, 0.5], M.stones), ...pane(0, 9.6, 20, 1.3, 1.9, false), box([0, 7.8, 38.6], [1.7, 1.7, 1.9], M.wood), rod([0, 6, 39], [0, 11, 39], 0.9, 0.8, M.iron),
    ...placed(pane(0, 10, 18, 1.2, 1.7, false), [0, 0], -Math.PI / 2 + 0.3), ...sack(6, 13.4, 2), ...sack(9.4, 11.6, 1.8), ...sack(8, 14.6, 1.7), ...barrel(-8.4, 12.4, 1.9),
  ], [0, 0], TURN);
}
export const SAILS = 10;
export const sails = (k) => placed([
  ball([0, 0.4, 0], [1.6, 1.2, 1.6], M.iron),
  ...range(4).flatMap((i) => placed([
    rod([0, 0, 0], [0, 0, 24], 0.5, 0.36, M.wood), box([2.2, 0.1, 14.4], [2.0, 0.14, 9], M.sail, { round: 0.06 }), ...range(7).map((j) => rod([-0.4, 0.4, 5.6 + j * 2.95], [4.4, 0.4, 5.6 + j * 2.95], 0.17, 0.17, M.wood)), rod([4.4, 0.3, 5.4], [4.4, 0.3, 23.6], 0.2, 0.2, M.wood),
  ], [0, 0], [0, ((i + k / SAILS) * Math.PI) / 2, 0])),
], [0, 0, 30], TURN); // high enough to turn above the ground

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
// Wheat in rows, with a cut corner and sheaves.
export const field = () => {
  const out = [];
  for (let row = 0; row < 9; row++) for (let i = 0; i < 34; i++) {
    const x = -33 + i * 2 + 1.2 * hash(i, row), y = -24 + row * 6 + 1.1 * (hash(i, row, 2) - 0.5), h = 4 + 1.4 * hash(i, row, 3);
    if (x > 12 && y > 10) continue;
    out.push(ball([x, y, h * 0.7], [1.0, 0.95, h * 0.72], M.wheat, { lump: 0.55 }));
  }
  const sheaf = (x, y) => [cone([x, y, 2.2], [1.9, 0.9, 2.2], M.straw, { lump: 0.3 }), cone([x, y, 5.4], [0.9, 2.1, 1.5], M.straw, { lump: 0.4 }), cone([x, y, 4], [1.05, 1.05, 0.3], M.leather)];
  return [...out, ...sheaf(17, 14), ...sheaf(24, 17), ...sheaf(30, 12), ...sheaf(21, 23)];
};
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

// Leaves on the outside of a few round clumps.
function crown(clumps, per, size, material, seed) {
  return clumps.flatMap(([x, y, z, r], c) => [
    ball([x, y, z], [r * 0.8, r * 0.8, r * 0.7], M.leaves("#26401c", "#26401c")),
    ...range(Math.round(per * r * r)).map((i) => {
      const n = Math.round(per * r * r), h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + c, k = Math.sqrt(1 - h * h), s = size * (0.75 + 0.6 * hash(seed + c, i));
      const out = r * (0.86 + 0.2 * hash(seed + c, i, 2));
      return ball([x + Math.cos(a) * k * out, y + Math.sin(a) * k * out, z + h * out * 0.84], [s, s, s * 0.62], material, { lump: size * 0.42, turn: [a, k * 0.9, 0] });
    }),
  ]);
}
const trunk = (high, r, seed, m = M.bark) => [
  rod([0, 0, 0], [0.8 * (hash(seed, 1) - 0.5), 0, high], r, r * 0.62, m, { lump: 0.35 }), ...range(5).map((i) => rod([0, 0, 1], [Math.cos(i * 1.3 + seed) * r * 1.9, Math.sin(i * 1.3 + seed) * r * 1.9, -0.2], r * 0.55, r * 0.25, m, { lump: 0.2 })),
];
export function oak(seed, [color, tip]) {
  const clumps = range(11).map((i) => {
    const a = i * 2.4 + seed * 1.9, low = i > 6, far = i ? (low ? 9.5 : 5.5) + 3 * hash(seed, i, 4) : 0;
    return [Math.cos(a) * far, Math.sin(a) * far, i ? (low ? 17 : 24) + 6 * hash(seed, i, 5) : 32, i ? (low ? 3.4 : 5) + 2 * hash(seed, i, 6) : 6];
  });
  return [...trunk(17, 1.9, seed), ...clumps.slice(1, 6).map(([x, y, z]) => rod([0, 0, 13], [x * 0.7, y * 0.7, z - 2], 0.95, 0.5, M.bark, { lump: 0.2 })), ...crown(clumps, 2.0, 1.12, M.leaves(color, tip, 0.6), seed)];
}
export function birch(seed) {
  const clumps = range(7).map((i) => { const a = i * 2.2 + seed, far = i % 3 ? 3.6 : 1; return [Math.cos(a) * far, Math.sin(a) * far, 18 + i * 3, 4.6 - i * 0.24]; });
  return [...trunk(24, 1.05, seed, M.birch), ...clumps.slice(0, 5).map(([x, y, z]) => rod([0, 0, z - 6], [x, y, z], 0.45, 0.25, M.birch)), ...crown(clumps, 1.2, 1.15, M.leaves("#7f9a3a", "#d4cf62"), seed)];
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
  const out = crown(clumps, 1.5, 1.0, M.leaves("#48702f", "#93b04c"), seed);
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
export const gold = () => {
  const stone = rocks(5, 5, 6.4, 0.2);
  return [...stone, ...range(46).map((i) => { const o = stone[(i * 3) % stone.length], h = 0.15 + 0.8 * hash(i, 6), a = i * 2.4, k = Math.sqrt(1 - h * h), r = Math.max(...o.size) + o.round; return box([o.at[0] + Math.cos(a) * k * r, o.at[1] + Math.sin(a) * k * r, o.at[2] + h * r * 0.9], [0.62, 0.5, 0.55].map((v) => v * (0.7 + 0.8 * hash(i, 9))), M.nugget, { turn: [i, i * 0.7, 0], round: 0.12 }); })];
};
const blade = (x, y, high, lean, a, m, r = 0.24) => { const mid = [x + Math.cos(a) * lean * 0.35, y + Math.sin(a) * lean * 0.35, high * 0.6]; return [rod([x, y, 0], mid, r, r * 0.8, m), rod(mid, [x + Math.cos(a) * lean, y + Math.sin(a) * lean, high], r * 0.8, r * 0.2, m)]; };
export function tuft(seed) {
  const m = M.leaves(["#6c8a35", "#7f9440", "#5c7d30", "#8f9648"][seed % 4], "#c3c86a", 0.4), petals = [null, "#f3efe2", "#f2cb45", "#d9647c", null, "#8f7fd0"][seed];
  return [...range(16).flatMap((i) => { const a = i * 2.4, r = 0.42 * Math.sqrt(i); return blade(Math.cos(a) * r, Math.sin(a) * r, 2.1 + 1.9 * hash(seed, i), 0.7 + 1.2 * hash(seed, i, 2), a, m); }),
    ...(petals ? range(6).flatMap((i) => { const a = i * 2.4 + 1, r = 0.8 * Math.sqrt(i + 0.6), z = 3 + 1.3 * hash(seed, i, 5), at = [Math.cos(a) * r, Math.sin(a) * r, z]; return [rod([at[0], at[1], 0], at, 0.14, 0.12, m), ball(at, [0.6, 0.6, 0.35], M.plain(petals)), ball(add(at, [0, 0.1, 0.3]), 0.25, M.nugget)]; }) : [])];
}
export const reeds = (seed) => range(20).flatMap((i) => { const a = i * 2.4 + seed, r = 0.8 * Math.sqrt(i), h = 7 + 5 * hash(seed, i), at = [Math.cos(a) * r * 1.4, Math.sin(a) * r * 0.8]; return [...blade(at[0], at[1], h, 1.6, a, M.leaves("#6b8238", "#bcc06a"), 0.28), ...(i % 4 ? [] : [rod([at[0], at[1], h * 0.9], [at[0], at[1], h * 0.9 + 2.4], 0.52, 0.45, M.plain("#6b4124"))])]; });
export const pebbles = (seed) => range(7).map((i) => ball([Math.cos(i * 2.4 + seed) * 1.5 * Math.sqrt(i), Math.sin(i * 2.4 + seed) * 1.5 * Math.sqrt(i), 0.15], [0.9, 0.75, 0.55].map((v) => v * (0.5 + 0.8 * hash(seed, i))), M.rock("#a89f8e", 0.2), { turn: [i] }));
