// The people of Smolony, built from shapes. They look along +x and are 17 units tall.
import { ball, box, cone, placed, rod, sheet } from "./render.mjs";
import * as M from "./materials.mjs";

const range = (n) => Array.from({ length: n }, (_, i) => i);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const TAU = Math.PI * 2;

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

// A hat with three corners. One thick edge of lace keeps its shape clear from far away.
const lace = M.plain("#eadcb0", 0, 0.1);
function tricorne() {
  const corner = (k, r, z) => [Math.cos(k * TAU / 3) * r + 0.1, Math.sin(k * TAU / 3) * r, z];
  return [
    ball([0.05, 0, 15.8], [1.65, 1.6, 1.35], hatFelt), cone([0.1, 0, 15.35], [2.1, 2.3, 0.3], hatFelt),
    ...range(3).flatMap((k) => [rod(corner(k, 2.75, 15.6), corner(k + 1, 2.75, 15.6), 0.62, 0.62, hatFelt), rod(corner(k, 2.95, 16.25), corner(k + 1, 2.95, 16.25), 0.27, 0.27, lace)]),
    ball([1.0, 1.75, 16.3], 0.72, M.cloth), rod([0.9, 1.7, 16.4], [-0.6, 1.9, 18.7], 0.34, 0.62, M.cloth),
  ];
}
// A musket from the butt towards the muzzle.
function musket(butt, way, length = 11.5) {
  const l = Math.hypot(...way), d = way.map((v) => v / l), at = (t) => add(butt, d, t);
  return [rod(at(0), at(2.6), 0.66, 0.42, M.wood), rod(at(2.4), at(8.4), 0.4, 0.34, M.wood), rod(add(at(2.8), [0, 0, 0.24]), add(at(length - 1.4), [0, 0, 0.24]), 0.25, 0.21, M.steel), rod(add(at(length - 1.6), [0, 0, 0.1]), add(at(length + 1.6), [0, 0, 0.1]), 0.18, 0.05, M.steel), ball(add(at(3), [0, 0, 0.3]), 0.36, M.brass)];
}

export const FIRE = 6, FALL = 5;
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
  // Falls on the back.
  fall: (k) => {
    const t = [0.12, 0.42, 0.85, 1.28, 1.47][k], down = Math.min(1, t / 1.47);
    const body = soldier({ feet: [[0.8 + down * 1.4, down * 0.4], [-0.7 + down * 1.8, down * 1.2]], bob: -0.2 }, [[1.6 - down * 1.4, 3.6 + down * 1.4, 11.5 + down * 1.6], [1.8 - down * 1.2, -3.8 - down, 11 + down]], k < 2 ? musket([2.4, 2.6, 8], [4, 2, 6]) : []);
    const gun = k < 2 ? [] : musket([2 + k * 0.3, 5.5, Math.max(0.6, 4.5 - k * 1.6)], [9, 3, k === 2 ? 4 : 0]);
    return [...placed(body, [-1.5 * down, 0, 1.3 * down], [0, -t, 0]), ...gun];
  },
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
// Tools: from the hand to the end of the handle.
const handle = (hand, end) => { const d = end.map((v, i) => v - hand[i]), l = Math.hypot(...d), u = d.map((v) => v / l); return { u, stick: rod(add(hand, u, -1.6), end, 0.3, 0.27, M.paleWood), side: [u[2], 0, -u[0]], turn: [0, Math.atan2(u[0], u[2]), 0] }; };
const axe = (hand, end) => { const { stick, side, turn } = handle(hand, end); return [stick, box(add(end, side, 0.9), [0.8, 0.2, 1.05], M.steel, { turn, round: 0.08 })]; };
const pick = (hand, end) => { const { u, stick, side } = handle(hand, end); return [stick, rod(end, add(add(end, side, 3.1), u, -0.9), 0.42, 0.14, M.steel), rod(end, add(add(end, side, -2.7), u, -0.8), 0.42, 0.22, M.steel)]; };
const hammer = (hand, end) => { const { stick, side } = handle(hand, end); return [stick, rod(add(end, side, -1.0), add(end, side, 1.15), 0.62, 0.62, M.steel)]; };
const hoe = (hand, end) => { const { u, stick, side } = handle(hand, end); return [stick, box(add(add(end, side, 0.9), u, 0.1), [1.0, 1.1, 0.16], M.steel, { turn: [0, Math.atan2(u[0], u[2]), 0], round: 0.06 })]; };
// Both hands swing a tool around the shoulders. `a` is the angle of the tool.
const swung = (tool, a, long, lean, bob) => {
  const reach = 3.9, hand = [Math.cos(a * 0.75) * reach + 0.3, 0.2, 10.9 + Math.sin(a * 0.75) * reach], end = add(hand, [Math.cos(a), 0, Math.sin(a)], long);
  return man({ feet: [[2.0, 0], [-1.7, 0]], bob }, [add(hand, [0, 0.45, 0]), add(hand, [-Math.cos(a) * 1.2, -0.45, -Math.sin(a) * 1.2])], tool(hand, end), lean);
};
const basket = (x, y, z, full) => [cone([x, y, z + 0.9], [1.35, 1.8, 0.9], M.straw), rod([x, y - 1.4, z + 1.8], [x, y, z + 3.6], 0.18, 0.18, M.leather), rod([x, y, z + 3.6], [x, y + 1.4, z + 1.8], 0.18, 0.18, M.leather), ...range(full).map((i) => ball([x + Math.cos(i * 2.4) * 0.4 * Math.sqrt(i), y + Math.sin(i * 2.4) * 0.4 * Math.sqrt(i), z + 2.0], 0.55, M.plain("#c62548", 0.3)))];
export const CHOP = 6, MINE = 6, BUILD = 4, FORAGE = 4, FARM = 5;
export const settler = {
  walk: (k) => { const w = walking(k), s = w.swing; return man(w, [[1.9, 2.0, 8.9], [0.5 + s * 2.4, -2.5, 7.5 + Math.abs(s) * 0.5]], axe([1.9, 2.0, 8.9], [-2.6, 2.7, 15.2]), 0.04); },
  // Cuts wood, and also fights with the axe.
  chop: (k) => swung(axe, [1.75, 2.35, 2.0, 0.75, -0.2, 0.35][k], 5.6, [-0.05, -0.12, -0.06, 0.14, 0.26, 0.12][k], k === 4 ? -0.7 : -0.3),
  mine: (k) => swung(pick, [1.7, 2.3, 1.9, 0.45, -0.75, -0.2][k], 5.8, [-0.02, -0.12, -0.04, 0.2, 0.42, 0.24][k], k === 4 ? -0.9 : -0.35),
  build: (k) => {
    const a = [1.5, 2.1, 0.7, 0.1][k], hand = add([1.2, 1.5, 10.4], [Math.cos(a) * 2.4, 0, Math.sin(a) * 2.4]);
    return man({ feet: [[1.4, 0], [-1.5, 0]], bob: -0.3 }, [hand, [3.5, -1.2, 9.6]], [...hammer(hand, add(hand, [Math.cos(a - 0.1), 0, Math.sin(a - 0.1)], 3.3)), rod([4.6, -1.2, 8.4], [4.6, -1.2, 10.6], 0.16, 0.12, M.iron)], [0.0, -0.05, 0.1, 0.16][k]);
  },
  // Bends down to a bush, and lays the berries in the basket on the arm.
  forage: (k) => {
    const lean = [0.5, 0.62, 0.45, 0.3][k], hand = [[4.4, 1.0, 9.6], [5.2, 0.4, 8.6], [4.0, -0.6, 9.2], [2.6, -1.5, 9.4]][k];
    return man({ feet: [[1.8, 0], [-1.4, 0]], bob: -0.8 }, [hand, [1.6, -2.6, 9.0]], basket(1.9, -3.4, 5.6, 6), lean);
  },
  farm: (k) => {
    const far = [6.4, 7.4, 6.0, 4.4, 5.2][k], high = [2.6, 0.7, 0.3, 0.3, 3.4][k], hand = [2.4 + (far - 5.6) * 0.45, 1.0, 9.0 + high * 0.25];
    return man({ feet: [[1.6, 0], [-1.6, 0]], bob: -0.4 }, [hand, [hand[0] - 1.8, -0.9, hand[2] + 1.4]], hoe(add(hand, [-2.6, -1.2, 2.2]), [far, 0.3, high]), [0.12, 0.26, 0.22, 0.14, 0.08][k]);
  },
  fall: (k) => {
    const t = [0.12, 0.42, 0.85, 1.28, 1.47][k], down = Math.min(1, t / 1.47);
    const body = man({ feet: [[0.8 + down * 1.4, down * 0.4], [-0.7 + down * 1.8, down * 1.2]], bob: -0.2 }, [[1.6 - down * 1.4, 3.6 + down * 1.4, 11.5 + down * 1.6], [1.8 - down * 1.2, -3.8 - down, 11 + down]], k < 1 ? axe([2.4, 2.6, 8], [3.4, 2.6, 13]) : []);
    return [...placed(body, [-1.5 * down, 0, 1.3 * down], [0, -t, 0]), ...(k < 1 ? [] : axe([1.5 + k * 0.3, 5.5, Math.max(0.6, 4.5 - k * 1.7)], [6 + k * 0.4, 6.5, Math.max(0.5, 7 - k * 2.4)]))];
  },
};

// ---- The pikeman: a steel helmet and breastplate, and a pike longer than two people

const steel = M.steel, glove = M.leather;
const kettle = () => [
  ball([0, 0, 15.7], [1.85, 1.75, 1.6], M.helmet), cone([0.05, 0, 15.45], [2.65, 2.1, 0.22], M.helmet, { round: 0.08 }), ball([0, 0, 17.0], [1.9, 0.3, 0.9], M.brass),
  rod([-1.2, 0, 16.6], [-2.9, 0, 18.0], 0.6, 0.95, M.cloth), ball([-3.1, 0, 17.4], [0.9, 0.7, 1.1], M.cloth),
];
function guard({ feet, bob }, hands, tool, lean = 0) {
  const top = [
    ball([0.1, 0, 10.0], [1.85, 2.15, 2.6], steel, { melt: 0.4 }), ball([0, 0, 8.4], [1.7, 1.95, 1.4], M.cloth, { melt: 0.4 }), cone([0, 0, 6.9], [2.35, 1.95, 0.95], M.cloth, { melt: 0.4 }), cone([0, 0, 8.0], [2.05, 2.05, 0.3], M.leather), ball([2.0, 0, 8.0], [0.2, 0.45, 0.45], M.brass),
    rod([1.2, -1.5, 11.6], [1.4, 1.6, 8.6], 0.45, 0.45, M.cloth), ball([0, 2.05, 11.5], [1.15, 0.95, 0.85], steel), ball([0, -2.05, 11.5], [1.15, 0.95, 0.85], steel), ball([0.2, 0, 12.1], [1.35, 1.4, 0.45], shirt),
    ...head(), ball([1.05, 0, 13.0], [0.85, 0.9, 0.75], hair), ...kettle(), ...hands.flatMap((hand, i) => arm(i ? -1 : 1, hand, M.cloth, glove)), ...tool,
  ];
  return [...legs(feet, 6.9 + bob, M.darkCloth, stocking, brown), ...(lean ? placed(top, [Math.sin(-lean) * 6.5, 0, bob + 6.5 * (1 - Math.cos(lean))], [0, lean, 0]) : raised(top, bob))];
}
// `at` is where the front hand holds it, `back` how much is behind the hand.
function pike(at, way, back = 6, long = 21) {
  const l = Math.hypot(...way), d = way.map((v) => v / l), p = (t) => add(at, d, t - back);
  return [rod(p(0), p(long), 0.32, 0.27, M.paleWood), rod(p(long - 2.6), p(long + 0.2), 0.34, 0.34, M.cloth), rod(p(long), p(long + 1.2), 0.52, 0.5, steel), rod(p(long + 1.2), p(long + 3.4), 0.5, 0.06, steel)];
}
export const STAB = 5;
export const pikeman = {
  walk: (k) => { const w = walking(k), s = w.swing; return guard(w, [[2.0, 2.3, 8.6], [0.6 + s * 2.3, -2.5, 7.4 + Math.abs(s) * 0.5]], pike([2.0, 2.4, 8.6], [-0.42, 0.04, 1], 5.5), 0.04); },
  stab: (k) => {
    const x = [1.0, -0.4, 4.0, 4.6, 2.2][k], tip = [2.2, 0.8, -0.3, -0.6, 1][k], stance = { feet: [[2.2 + Math.max(0, x) * 0.25, 0], [-2.1, 0.1]], bob: -0.5 - Math.max(0, x) * 0.08 };
    return guard(stance, [[x - 1.6, 1.7, 9.0], [x + 1.6, 0.2, 9.6]], pike([x + 1.6, 0.6, 9.5], [10, -0.3, tip], 8.5), [0, -0.1, 0.2, 0.24, 0.08][k]);
  },
  fall: (k) => {
    const t = [0.12, 0.42, 0.85, 1.28, 1.47][k], down = Math.min(1, t / 1.47);
    const body = guard({ feet: [[0.8 + down * 1.4, down * 0.4], [-0.7 + down * 1.8, down * 1.2]], bob: -0.2 }, [[1.6 - down * 1.4, 3.6 + down * 1.4, 11.5 + down * 1.6], [1.8 - down * 1.2, -3.8 - down, 11 + down]], []);
    return [...placed(body, [-1.5 * down, 0, 1.3 * down], [0, -t, 0]), ...pike([1 + k * 0.5, 4.6, [9, 7.4, 4.2, 1.2, 0.5][k]], [10, 2.4, [16, 9, 3, 0.4, 0][k]])];
  },
};

// ---- The ranger: a leather coat, a short cape and a round hat, and a rifle longer than a musket

const buckskin = M.plain("#a87a48", 0.03, 0.35), fringe = M.plain("#d0a468", 0, 0.3), felt = M.plain("#54432c", 0.04);
const roundHat = () => [
  cone([0.05, 0, 15.35], [3.5, 3.2, 0.24], felt, { round: 0.12 }), ball([0, 0, 16.0], [1.75, 1.7, 1.5], felt), cone([0, 0, 15.85], [1.9, 1.84, 0.36], M.cloth),
  // One side of the brim is turned up, with a feather behind it.
  ball([0.1, 2.75, 16.5], [1.6, 0.45, 1.35], felt), rod([-0.6, 2.7, 16.0], [-2.0, 2.9, 18.2], 0.3, 0.5, M.white), rod([-2.0, 2.9, 18.2], [-3.4, 2.9, 19.8], 0.5, 0.08, M.white),
];
const rifle = (butt, way) => musket(butt, way, 14);
// `kneel` puts the hind knee on the ground.
function hunter({ feet, bob }, hands, gun, lean = 0, kneel = false) {
  const top = [
    ball([0.05, 0, 9.7], [1.65, 2.15, 2.9], buckskin, { melt: 0.5 }), cone([-0.1, 0, 6.4], [2.4, 1.8, 1.4], buckskin, { melt: 0.5, round: 0.15 }), cone([-0.1, 0, 5.1], [2.55, 2.45, 0.3], fringe),
    cone([0, 0, 7.75], [2.02, 2.02, 0.34], M.cloth), ball([1.9, 0, 7.75], [0.2, 0.42, 0.42], M.brass), rod([1.5, 1.3, 11.4], [1.6, -1.5, 8.4], 0.3, 0.3, M.leather), rod([-0.2, -2.5, 7.9], [1.5, -2.6, 6.8], 0.7, 0.3, M.plain("#e9dfc4", 0.2)),
    // The cape in the color of the colony.
    cone([-0.45, 0, 10.7], [2.95, 1.5, 2.1], M.cloth, { melt: 0.5, round: 0.2 }), ball([-1.6, 0, 9.4], [1.2, 2.3, 2.9], M.cloth, { melt: 0.6 }), ball([0.9, 0, 12.0], [0.9, 1.0, 0.5], M.cloth, { melt: 0.3 }),
    ...head(), ball([1.05, 0, 13.0], [0.75, 0.9, 0.7], hair), ...roundHat(), ...hands.flatMap((hand, i) => arm(i ? -1 : 1, hand, buckskin, fringe)), ...gun,
  ];
  const below = kneel ? [
    rod([0, 0.95, 4.6], [3.3, 1.3, 4.3], 1.2, 0.95, M.cloth), rod([3.3, 1.3, 4.3], [3.0, 1.3, 1.0], 0.9, 0.65, brown), rod([2.8, 1.3, 0.65], [4.5, 1.5, 0.55], 0.72, 0.58, brown),
    rod([0, -0.95, 4.6], [-0.5, -1.3, 1.1], 1.2, 0.95, M.cloth), rod([-0.5, -1.3, 1.0], [-3.9, -1.3, 0.9], 0.9, 0.65, brown), rod([-3.9, -1.3, 0.9], [-4.4, -1.3, 0.3], 0.7, 0.5, brown),
  ] : legs(feet, 6.9 + bob, M.cloth, brown, brown);
  const down = kneel ? -2.4 : bob;
  return [...below, ...(lean ? placed(top, [Math.sin(-lean) * 6.5, 0, down + 6.5 * (1 - Math.cos(lean))], [0, lean, 0]) : raised(top, down))];
}
export const ranger = {
  // Carries the rifle across the chest.
  walk: (k) => { const w = walking(k), s = w.swing; return hunter(w, [[2.6, 1.9 + s * 0.2, 9.2], [2.4, -1.7 + s * 0.2, 7.8]], rifle([1.9, -3.8, 6.4], [1.1, 7.4, 4.6]), 0.07); },
  // Kneels to shoot, and stands up to load.
  fire: (k) => {
    const up = { feet: [[1.8, 0], [-1.6, 0.1]], bob: -0.3 };
    return [
      () => hunter({ feet: [[2.4, 0], [-2.2, 0.3]], bob: -1.3 }, [[2.0, 1.5, 9.6], [2.8, -0.4, 9.8]], rifle([0.2, 1.8, 7.9], [8, -1.8, 4.5])),
      () => hunter(up, [[1.9, 1.5, 11.3], [4.4, 0.3, 11.4]], rifle([-0.3, 1.5, 11.6], [10, -0.6, 0.3]), 0.05, true),
      () => hunter(up, [[1.2, 1.7, 11.5], [3.6, 0.3, 11.8]], rifle([-1.1, 1.6, 11.6], [10, -0.6, 1.1]), -0.1, true),
      () => hunter({ feet: [[2.2, 0], [-2.0, 0.2]], bob: -1.0 }, [[1.8, 1.5, 9.4], [3.0, -0.4, 10.0]], rifle([0.4, 1.7, 7.8], [7, -1.6, 6.5])),
      () => hunter(up, [[2.3, 0.9, 8.6], [2.4, -0.5, 14.2]], [...rifle([2.4, 0.7, 0.9], [0.8, -0.6, 11]), rod([2.8, -0.2, 13.0], [2.6, -0.4, 18.5], 0.14, 0.14, M.paleWood)]),
      () => hunter(up, [[2.3, 0.9, 8.6], [2.6, -0.3, 12.0]], [...rifle([2.4, 0.7, 0.9], [0.8, -0.6, 11]), rod([2.8, -0.2, 12.4], [2.7, -0.3, 15.6], 0.14, 0.14, M.paleWood)]),
    ][k]();
  },
  fall: (k) => {
    const t = [0.12, 0.42, 0.85, 1.28, 1.47][k], down = Math.min(1, t / 1.47);
    const body = hunter({ feet: [[0.8 + down * 1.4, down * 0.4], [-0.7 + down * 1.8, down * 1.2]], bob: -0.2 }, [[1.6 - down * 1.4, 3.6 + down * 1.4, 11.5 + down * 1.6], [1.8 - down * 1.2, -3.8 - down, 11 + down]], k < 2 ? rifle([2.4, 2.6, 8], [4, 2, 6]) : []);
    const gun = k < 2 ? [] : rifle([2 + k * 0.3, 5.5, Math.max(0.6, 4.5 - k * 1.6)], [9, 3, k === 2 ? 4 : 0]);
    return [...placed(body, [-1.5 * down, 0, 1.3 * down], [0, -t, 0]), ...gun];
  },
};

// ---- The rider

const coat = M.plain("#7a4a2a", 0.12, 0.2), points = M.plain("#2f211a", 0.06), hoof = M.plain("#1f1814"), muzzle = M.plain("#4a3024");
// `legs`: for each leg [forward, lift]. `nod` moves the head, `pitch` lifts the front.
function horse(steps, { nod = 0, pitch = 0, bob = 0 }, rider) {
  const leg = ([x, lift], at, side, hind) => {
    const hip = [at, side * 1.75, 8.2], heel = [at + x + (hind ? -0.4 : 0.1), side * 1.75, 1.3 + lift], knee = joint(hip, heel, 3.85, [hind ? -0.35 : 1, 0, 0.1]);
    return [rod(hip, knee, 1.45, 0.85, coat, { melt: 0.8 }), rod(knee, heel, 0.8, 0.55, points), rod(heel, add(heel, [0.35, 0, -0.75]), 0.6, 0.75, hoof)];
  };
  const poll = [9.6, 0, 16.6 + nod], nose = [12.6, 0, 13.7 + nod * 1.4];
  const body = [
    ball([0, 0, 9.8], [6.4, 2.85, 3.0], coat, { melt: 1.2 }), ball([4.0, 0, 10.0], [3.0, 2.55, 3.1], coat, { melt: 1.2 }), ball([-4.4, 0, 10.2], [3.1, 2.75, 3.0], coat, { melt: 1.2 }),
    rod([5.0, 0, 11.2], poll, 2.2, 1.15, coat, { melt: 1.2 }), ball(poll, [1.5, 1.05, 1.3], coat, { melt: 0.8 }), rod(add(poll, [0.4, 0, -0.1]), nose, 1.15, 0.8, coat, { melt: 0.8 }), ball(add(nose, [0.2, 0, -0.1]), [0.85, 0.72, 0.75], muzzle),
    ...[1, -1].flatMap((s) => [rod(add(poll, [-0.2, s * 0.6, 0.9]), add(poll, [0, s * 0.85, 2.4]), 0.42, 0.08, coat), ball(add(poll, [1.0, s * 0.95, -0.2]), 0.26, eye)]),
    ...range(6).map((i) => ball(add(mid([4.0, 0, 13.6], poll, i / 5), [-0.9, 0, 0.75 + i * 0.06]), [0.95, 0.42, 0.95], points)), ball(add(poll, [0.9, 0, 0.8]), [0.7, 0.35, 0.5], points), ball(mid(poll, nose, 0.55).map((v, i) => v + [0.45, 0, 0.75][i]), [0.8, 0.28, 0.22], shirt, { turn: [0, 0.75, 0] }),
    rod(mid(poll, nose, 0.7), add(mid(poll, nose, 0.7), [0, 0, -0.01]), 1.05, 1.05, M.leather), ...[1, -1].map((s) => rod(add(mid(poll, nose, 0.7), [0, s * 1.0, 0]), [2.6, s * 0.9, 14.2], 0.16, 0.16, M.leather)),
    rod([-7.0, 0, 11.4], [-8.8, 0, 9.6], 0.75, 1.0, points, { melt: 0.5 }), rod([-8.8, 0, 9.6], [-9.4 - nod, 0, 5.4], 1.0, 0.3, points, { melt: 0.5 }),
    // The saddle and its cloth in the color of the colony.
    cone([-0.7, 0, 9.9], [3.18, 3.18, 3.0], M.cloth, { turn: [0, Math.PI / 2, 0] }), ...[-3.75, 2.35].map((x) => cone([x, 0, 9.9], [3.24, 3.24, 0.26], M.brass, { turn: [0, Math.PI / 2, 0] })), ball([-0.4, 0, 12.7], [2.4, 1.7, 0.75], M.leather), ball([-2.7, 0, 13.3], [0.5, 1.4, 0.8], M.leather),
    ...rider,
  ];
  return [...leg(steps[0], 4.4, 1, false), ...leg(steps[1], 4.4, -1, false), ...leg(steps[2], -4.6, 1, true), ...leg(steps[3], -4.6, -1, true), ...placed(body, [0, 0, bob + (pitch ? 1.2 * Math.abs(pitch) : 0)], [0, -pitch, 0])];
}
const crested = () => [
  ball([0.05, 0, 15.2], [1.8, 1.7, 1.75], M.brass), cone([0.4, 0, 14.75], [2.4, 2.0, 0.22], black), ball([-0.3, 0, 17.1], [1.7, 0.45, 0.75], M.brass),
  ...range(5).map((i) => ball([1.2 - i * 0.95, 0, 18.0 - i * i * 0.13], [0.85, 0.6, 0.95], M.cloth)), rod([-2.4, 0, 16.4], [-3.0, 0, 12.6], 0.75, 0.35, M.cloth),
];
// Sits with its hips at 0, 0, 7 of a standing person.
function rider(hands, tool, lean = 0) {
  const top = [
    ball([0.05, 0, 9.7], [1.65, 2.15, 2.9], M.coat, { melt: 0.5 }), cone([-0.3, 0, 7.0], [2.4, 1.8, 1.0], M.cloth, { melt: 0.5 }), cone([0, 0, 7.8], [1.98, 1.98, 0.3], M.leather), ball([1.15, 0, 11.7], [0.72, 0.62, 0.8], shirt), ball([0, 2.1, 11.7], [1, 0.8, 0.45], M.brass), ball([0, -2.1, 11.7], [1, 0.8, 0.45], M.brass),
    ...head(), ...crested(), ...hands.flatMap((hand, i) => arm(i ? -1 : 1, hand, M.cloth, glove)), ...tool,
  ];
  const seat = [1, -1].flatMap((s) => [rod([0, s * 1.2, 6.9], [2.3, s * 3.2, 5.2], 1.15, 0.95, breeches), rod([2.3, s * 3.2, 5.2], [1.3, s * 3.55, 1.5], 0.95, 0.7, black), rod([1.1, s * 3.55, 1.1], [2.6, s * 3.7, 0.9], 0.7, 0.5, black)]);
  return [...seat, ...(lean ? placed(top, [-Math.sin(lean) * 6.5, 0, 6.5 * (1 - Math.cos(lean))], [0, lean, 0]) : top)];
}
const sabre = (hand, a, side = 0) => { const p = (t, up) => add(hand, [Math.cos(a) * t - Math.sin(a) * up, side * t, Math.sin(a) * t + Math.cos(a) * up]); return [rod(p(-0.8, 0), p(0.8, 0), 0.3, 0.3, black), ball(p(0.9, 0), [0.5, 0.75, 0.75], M.brass), rod(p(1, 0), p(4, 0.4), 0.3, 0.28, steel), rod(p(4, 0.4), p(7.6, -0.2), 0.28, 0.1, steel)]; };
const seated = (shapes) => placed(shapes, [-0.6, 0, 6.3]);
export const STRIKE = 5;
export const cavalry = {
  // A canter: the hind legs, then the front ones, and a moment in the air.
  walk: (k) => {
    if (k === WALK) return horse([[0.3, 0], [-0.3, 0], [0.4, 0], [-0.5, 0]], {}, seated(rider([[2.6, 1.2, 8.2], [1.9, -2.6, 8.0]], sabre([1.9, -2.6, 8.0], 1.9))));
    const t = k / WALK, leg = (d) => { const [x, lift] = foot(t + d); return [x * 1.55, lift * 1.55]; }, wave = Math.sin(t * TAU);
    return horse([leg(0), leg(0.14), leg(0.5), leg(0.62)], { nod: -0.7 * wave, pitch: 0.075 * Math.cos(t * TAU), bob: 0.45 * Math.sin(t * 2 * TAU) }, seated(rider([[2.8, 1.2, 8.2], [1.9, -2.6, 8.2]], sabre([1.9, -2.6, 8.2], 1.9), 0.12)));
  },
  strike: (k) => {
    const a = [1.7, 2.3, 0.7, -0.5, 0.9][k], hand = [[1.2, -2.2, 13.2], [0.2, -2.6, 14.4], [3.6, -2.4, 11.6], [3.4, -2.6, 8.0], [2.4, -2.6, 10]][k];
    return horse([[[0.8, 0.8], [1.6, 2.4], [1.2, 0.8], [0.6, 0], [0.4, 0]][k], [[-0.2, 0], [0.6, 1.4], [0.6, 0], [0, 0], [-0.2, 0]][k], [0.7, 0], [-0.7, 0]], { pitch: [0.06, 0.16, 0.05, 0, 0.02][k], nod: [0.3, 0.6, -0.4, -0.8, -0.2][k] }, seated(rider([[2.6, 1.2, 8.2], hand], sabre(hand, a, -0.12), [-0.05, -0.12, 0.14, 0.26, 0.1][k])));
  },
  // The horse goes down on its side, and the rider is thrown off.
  fall: (k) => {
    const t = [0.12, 0.45, 0.9, 1.3, 1.45][k], f = k / 4;
    const mount = horse([[1.2 + f, f * 1.4], [-0.6 + f, f * 2], [0.6 - f, f * 1.2], [-0.8 - f, f * 2]], { nod: -1.4 * f, pitch: 0.05 * (1 - f) }, []);
    const lost = rider([[1.6, 3.8, 12.4], [1.2, -4.2, 12.2]], []);
    return [...placed(mount, [0, 5.5 * f * 0.3, 1.9 * Math.min(1, t)], [0, 0, t]), ...placed(lost, [-0.6 - 7.4 * f, -1 - 6.5 * f, [6.3, 5.4, 2.6, 0.4, 0.1][k]], [0.5 * f, -t, 0]), ...sabre([6 * f + 2, -7 * f - 2, Math.max(0.5, 12 - k * 4)], 1.6 * (1 - f))];
  },
};

// ---- The siege gun and its crew of two. It points along +x, like everyone.

const GUN_SIZE = 1.3;
// A wheel with 8 spokes, so that it looks the same after an eighth of a turn.
const wheel = (y, roll) => {
  const spoke = (i, r) => { const a = (i / 8) * TAU - roll; return [Math.cos(a) * r, y, 4.2 + Math.sin(a) * r]; };
  return [...range(8).flatMap((i) => [rod(spoke(i, 3.7), spoke(i + 1, 3.7), 0.62, 0.62, M.paleWood), rod(spoke(i, 4.2), spoke(i + 1, 4.2), 0.3, 0.3, M.iron), rod([0, y, 4.2], spoke(i, 3.6), 0.4, 0.34, M.paleWood)]), rod([0, y - 0.9, 4.2], [0, y + 0.9, 4.2], 1.0, 1.0, M.iron)];
};
// The painted sides of the carriage show the color of the colony.
const cannon = (roll = 0) => [
  rod([-4.4, 0, 6.0], [2.0, 0, 6.7], 1.85, 1.65, M.iron, { melt: 0.3 }), rod([2.0, 0, 6.7], [9.2, 0, 7.5], 1.45, 1.1, M.iron), rod([8.6, 0, 7.43], [9.6, 0, 7.55], 1.5, 1.5, M.iron), ball([9.75, 0, 7.57], [0.2, 0.75, 0.75], M.dark), ball([-5.6, 0, 5.85], 0.85, M.iron), cone([-4.8, 0, 5.95], [1.95, 1.95, 0.4], M.brass, { turn: [0, Math.PI / 2, 0] }),
  ...[[-2.8, 2.0], [2.2, 1.75], [6.4, 1.45]].map(([x, r]) => cone([x, 0, 6.0 + (x + 4.4) * 0.11], [r, r, 0.35], M.brass, { turn: [0, Math.PI / 2, 0] })),
  ...[-1, 1].flatMap((s) => [rod([2.6, s * 1.9, 4.9], [-3.2, s * 1.8, 4.3], 1.0, 0.95, M.cloth), rod([-3.2, s * 1.8, 4.3], [-9.8, s * 0.7, 0.9], 0.95, 0.75, M.cloth)]), rod([-10.6, -0.9, 0.8], [-10.6, 0.9, 0.8], 0.75, 0.75, M.iron), rod([0, -3.6, 4.2], [0, 3.6, 4.2], 0.6, 0.6, M.wood),
  ...wheel(3.3, roll), ...wheel(-3.3, roll),
];
const at = (shapes, x, y, way = 0) => placed(shapes, [x, y, 0], way);
const siegeGun = (roll, back = 0) => placed(cannon(roll), [2.5 - back, 0, 0], 0, GUN_SIZE);
const rammer = (from, to) => [rod(from, to, 0.24, 0.24, M.paleWood), rod(mid(from, to, 0.9), to, 0.75, 0.75, linen)];
const burning = (hand) => [rod(add(hand, [-1.5, 0, -1.2]), add(hand, [3.2, 0, 2.2]), 0.22, 0.2, M.paleWood), ball(add(hand, [3.4, 0, 2.35]), 0.5, M.ember)];
export const SHOOT = 5;
export const gun = {
  // Two men push it by the wheels. One round of their steps is three eighths of a turn.
  walk: (k) => {
    const w = walking(k), roll = (k % WALK / WALK) * TAU * 3 / 8, push = (s) => soldier(k === WALK ? { feet: [[1.2, 0], [-1.6, 0]], bob: -0.2 } : w, [[3.6, 1.2, 8.4], [3.6, -1.2, 8.4]], [], k === WALK ? 0.1 : 0.26 + 0.03 * s);
    return [...siegeGun(roll), ...at(push(1), -6.2, 6.6), ...at(push(-1), -6.2, -6.6)];
  },
  // Aims, shoots, jumps back, and is loaded again.
  fire: (k) => {
    const back = [0, 0, 1.6, 2.6, 1.0][k], still = { feet: [[1.0, 0], [-1.0, 0]], bob: -0.2 }, low = { feet: [[1.6, 0], [-1.6, 0.1]], bob: -0.9 };
    const loader = [
      () => at(soldier(still, [[2.2, 1.9, 9.4], [2.2, -1.9, 8]], rammer([2.2, 2.0, 2.0], [2.2, 1.9, 17.5])), 4, -9.5),
      () => at(soldier(low, [[1.4, 1.5, 13.2], [1.4, -1.5, 13.2]], []), 2, -9.5, 0.3), // hands on the ears
      () => at(soldier(low, [[1.4, 1.5, 13.2], [1.4, -1.5, 13.2]], [], -0.08), 2, -9.8, 0.3),
      () => at(soldier(still, [[2.4, 1.2, 10.6], [2.6, -1.0, 9.8]], rammer([1.6, 2.6, 8.8], [3.4, -8.5, 10.6])), 7, -9.5, 0.9),
      () => at(soldier(still, [[3.2, 1.0, 9.8], [3.6, -0.6, 9.6]], rammer([2.0, 7.5, 9.8], [3.6, -5.5, 9.4]), 0.12), 14, -7.5, 1.9),
    ][k]();
    const shooter = [
      () => at(soldier(low, [[3.0, 1.0, 9.0], [3.2, -1.0, 9.2]], [], 0.22), -9.5, 5.2, -0.35),
      () => at(soldier(still, [[3.6, 0.4, 10.0], [0.4, -2.6, 8]], burning([3.6, 0.4, 10.0]), 0.1), -8, 7.2, -0.7),
      () => at(soldier(still, [[3.0, 0.8, 9.6], [0.4, -2.6, 8]], burning([3.0, 0.8, 9.6]), -0.1), -9, 7.8, -0.6),
      () => at(soldier(still, [[2.2, 1.6, 9.0], [0.4, -2.6, 8]], burning([2.2, 1.6, 9.0])), -9, 7.6, -0.4),
      () => at(soldier(low, [[3.4, 1.2, 8.6], [3.4, -1.2, 8.6]], [], 0.3), -8.4, 6.4),
    ][k]();
    return [...siegeGun(0, back), ...loader, ...shooter];
  },
  // A wheel breaks, the barrel sinks to the ground, and the crew falls.
  fall: (k) => {
    const t = [0.12, 0.42, 0.85, 1.28, 1.47][k], f = k / 4, down = Math.min(1, t / 1.47);
    const lost = () => [...placed(soldier({ feet: [[0.8 + down * 1.4, down * 0.4], [-0.7 + down * 1.8, down * 1.2]], bob: -0.2 }, [[1.6 - down * 1.4, 3.6 + down * 1.4, 11.5 + down * 1.6], [1.8 - down * 1.2, -3.8 - down, 11 + down]], []), [-1.5 * down, 0, 1.3 * down], [0, -t, 0])];
    const body = placed(cannon(f * 0.4).filter((o) => k < 2 || o.at[1] > -2.6), [2.5, 0, 0], [-0.34 * f, 0.12 * f, 0], GUN_SIZE);
    const loose = k < 2 ? [] : placed(wheel(0, 0.3), [5 + f * 2, -8 - f * 2, 1.2 * (1 - f) + 0.6], [-1.5 * f, 0, 0.4], GUN_SIZE).map((o) => o);
    return [...body, ...loose, ...at(lost(), -8, 7.5, 0.4), ...at(lost(), -7, -8, -0.5)];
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
