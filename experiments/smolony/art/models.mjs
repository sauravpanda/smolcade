// The things of Smolony, built from shapes. People and horses look along +x.
import { ball, box, cone, gable, hash, placed, rod, spire } from "./render.mjs";
import * as M from "./materials.mjs";

const hat = M.plain("#2b2420"), hair = M.plain("#4a3020"), shirt = M.plain("#e6dcc0"), straw = M.plain("#d8b35e");
const breeches = M.plain("#d8cfb4"), brown = M.plain("#6b4c30"), black = M.plain("#241d1a");

// Poses: 0 stands, 1 to 4 walk, 5 and 6 strike or shoot.
export const POSES = 7;

function legs(step, m, boots) {
  return [1, -1].flatMap((side) => {
    const swing = step * side * 2.3, lift = Math.max(0, -step * side) * 0.5;
    const knee = [swing * 0.55 + 0.35, side * 1.15, 3.4], foot = [swing, side * 1.2, 0.9 + lift];
    return [rod([0, side * 1.05, 6.4], knee, 1.15, 0.95, m), rod(knee, foot, 0.92, 0.75, boots), rod(foot, [foot[0] + 1.2, foot[1], foot[2] - 0.1], 0.72, 0.6, boots)];
  });
}
const arm = (side, elbow, hand, m) => [rod([0, side * 2.05, 9.9], elbow, 0.85, 0.75, m), rod(elbow, hand, 0.72, 0.6, m), ball(hand, [0.72, 0.72, 0.72], M.skin)];
const head = [ball([0.25, 0, 12.6], [1.35, 1.25, 1.5], M.skin), ball([-0.35, 0, 12.8], [1.3, 1.35, 1.35], hair), rod([0, 0, 10.6], [0.1, 0, 12], 0.75, 0.75, M.skin)];
const step = (pose) => (pose >= 1 && pose <= 4 ? Math.sin(((pose - 1) / 4) * 2 * Math.PI + 0.4) : 0);

export function settler(pose) {
  const s = step(pose);
  const tool = (from, to, blade) => [rod(from, to, 0.28, 0.28, M.wood), ball(blade, [0.55, 0.45, 1.15], M.steel)];
  const arms = pose === 5
    ? [...arm(1, [0.6, 2.6, 11.6], [0.2, 1.4, 14], shirt), ...arm(-1, [0.6, -2.4, 11.6], [0.4, -0.6, 14], shirt), ...tool([0.4, 0.4, 13.6], [-3.4, 0.4, 16.8], [-3.6, 0.4, 16.2])]
    : pose === 6
      ? [...arm(1, [1.8, 2.2, 8.4], [3.3, 0.9, 7.2], shirt), ...arm(-1, [1.8, -2, 8.4], [3.3, -0.5, 7], shirt), ...tool([2.8, 0.2, 7.6], [7.2, 0.2, 4.4], [7.3, 0.2, 3.8])]
      : [...arm(1, [-s * 1.1 + 0.2, 2.6, 7.9], [-s * 2 + 0.9, 2.5, 6.3], shirt), ...arm(-1, [s * 1.1 + 0.2, -2.6, 7.9], [s * 2 + 0.9, -2.5, 6.3], shirt)];
  return [
    ...legs(s, brown, M.leather), ...head, ...arms,
    rod([0, 0, 6.8], [0.1, 0, 9.7], 1.85, 1.85, M.cloth), cone([0, 0, 5.8], [2.35, 1.9, 1.1], M.cloth), cone([0, 0, 6.8], [2, 2, 0.3], M.leather),
    cone([0.1, 0, 13.55], [2.7, 2.5, 0.2], straw), ball([0.05, 0, 13.9], [1.4, 1.4, 1.15], straw), cone([0.05, 0, 13.95], [1.45, 1.42, 0.22], M.cloth),
  ];
}

export function musketeer(pose) {
  const s = step(pose), aims = pose >= 5;
  const back = pose === 5 ? -0.7 : 0;
  const gun = aims
    ? [rod([-0.6 + back, 1.2, 10], [2.4 + back, 1, 10.7], 0.55, 0.42, M.wood), rod([2.4 + back, 1, 10.7], [9.6 + back, 0.7, 11.1], 0.34, 0.26, M.steel), rod([2 + back, 1, 10.4], [7 + back, 0.8, 10.7], 0.34, 0.3, M.wood)]
    : [rod([1.7, 2.1, 6.4], [0.6, 2.3, 9.2], 0.6, 0.42, M.wood), rod([0.6, 2.3, 9.2], [-2.6, 2.6, 16.8], 0.36, 0.28, M.steel), rod([0.7, 2.2, 9], [-1.4, 2.4, 14.2], 0.36, 0.3, M.wood)];
  const arms = aims
    ? [...arm(1, [0.7, 2.9, 9], [1.9 + back, 1.3, 10.2], M.cloth), ...arm(-1, [2, -1.7, 9.2], [4.6 + back, 0.4, 10.2], M.cloth)]
    : [...arm(1, [0.3, 2.9, 8], [1.5, 2.3, 7.2], M.cloth), ...arm(-1, [s * 1.1, -2.7, 7.9], [s * 2 + 0.7, -2.6, 6.4], M.cloth)];
  return [
    ...legs(s, breeches, black), ...head, ...arms, ...gun,
    cone([0.05, 0, 8.7], [1.95, 1.75, 1.9], M.coat, { round: 0.25 }), cone([-0.15, 0, 5.4], [2.75, 1.95, 1.7], M.cloth), cone([0, 0, 7], [2.05, 2.05, 0.28], M.leather),
    ball([0.05, 0, 13.7], [2.55, 2.2, 0.55], hat), ball([0, 0, 14.1], [1.35, 1.3, 1.1], hat), rod([0.3, -1.5, 14.1], [-1.9, -1.9, 15.8], 0.42, 0.6, shirt),
    box([-1.9, -1.2, 8.8], [0.5, 1, 1.1], M.leather, { round: 0.2 }),
  ];
}

export function pikeman(pose) {
  const s = step(pose);
  const pike = (from, to) => { const d = to.map((v, i) => v - from[i]), l = Math.hypot(...d); return [rod(from, to, 0.3, 0.27, M.wood), rod(to, to.map((v, i) => v + (d[i] / l) * 2.2), 0.62, 0.05, M.steel)]; };
  const x = pose === 5 ? 3 : -1;
  const weapon = pose >= 5 ? pike([x - 6.5, 1.5, 8], [x + 9, 0.4, 9]) : pike([1.6, 2.5, 0.8], [1.2, 2.5, 20]);
  const arms = pose >= 5
    ? [...arm(1, [-0.6 + x * 0.3, 3, 8.6], [x - 1.4, 1.5, 8.3], M.cloth), ...arm(-1, [1.8 + x * 0.3, -1.9, 8.9], [x + 3, 0.7, 8.6], M.cloth)]
    : [...arm(1, [0.6, 3, 8.6], [1.6, 2.4, 9], M.cloth), ...arm(-1, [s * 1.1, -2.7, 7.9], [s * 2 + 0.7, -2.6, 6.4], M.cloth)];
  return [
    ...legs(s, M.cloth, M.leather), ...head, ...arms, ...weapon,
    rod([0, 0, 7.4], [0.15, 0, 9.7], 2.05, 2.1, M.steel), cone([0, 0, 5.9], [2.7, 2, 1.15], M.cloth), cone([0, 0, 7], [2.15, 2.15, 0.28], M.leather),
    ball([0.05, 0, 13.5], [1.6, 1.5, 1.5], M.steel), ball([0.1, 0, 13.1], [2.5, 1.9, 0.38], M.steel), rod([-1.2, 0, 14.6], [1.2, 0, 14.6], 0.4, 0.4, M.steel),
  ];
}

export function cavalry(pose) {
  const s = step(pose), bay = M.hide("#8a5230"), mane = M.plain("#2a1a12");
  const hoof = (x, y, swing) => {
    const knee = [x + swing * 1.6 + 0.3, y, 3.6], foot = [x + swing * 2.9, y, 0.8 + Math.max(0, swing) * 0.7];
    return [rod([x, y, 6.6], knee, 1.35, 0.8, bay), rod(knee, foot, 0.72, 0.55, bay), rod(foot, [foot[0] + 0.3, y, foot[2] - 0.2], 0.78, 0.8, mane)];
  };
  const bob = Math.abs(s) * 0.4, z = 4 + bob;
  const horse = [
    ball([0, 0, 7.8 + bob], [5.4, 2.3, 2.5], bay), ball([3.6, 0, 8.2 + bob], [2.4, 2, 2.5], bay), ball([-3.4, 0, 8.2 + bob], [2.5, 2.25, 2.4], bay),
    rod([4.2, 0, 9 + bob], [7, 0, 13.4 + bob], 1.8, 1.15, bay), rod([6.9, 0, 13.8 + bob], [9.6, 0, 12.2 + bob], 1.2, 0.78, bay),
    rod([6.6, 0.6, 14.6 + bob], [6.5, 0.7, 15.8 + bob], 0.4, 0.12, bay), rod([6.6, -0.6, 14.6 + bob], [6.5, -0.7, 15.8 + bob], 0.4, 0.12, bay),
    rod([3.2, 0, 10.6 + bob], [6, 0, 14.6 + bob], 0.75, 0.6, mane, 0.2), rod([-5.4, 0, 9 + bob], [-7.4, 0, 4.6], 0.75, 0.45, mane, 0.2),
    ...hoof(3.7, 1.2, s), ...hoof(3.7, -1.2, -s), ...hoof(-3.6, 1.3, -s), ...hoof(-3.6, -1.3, s),
    ball([-0.3, 0, 8.5 + bob], [2.9, 2.55, 2.45], M.cloth), rod([7.4, 0, 12.4 + bob], [2, 1.2, 11.6 + bob], 0.16, 0.16, M.leather),
  ];
  const body = [
    ...[1, -1].flatMap((side) => [rod([-0.3, side * 1.2, 7.2], [1.5, side * 2.7, 5.4], 1.1, 0.9, breeches), rod([1.5, side * 2.7, 5.4], [0.9, side * 2.9, 2.2], 0.9, 0.7, black), rod([0.9, side * 2.9, 2.2], [2, side * 2.9, 2], 0.65, 0.55, black)]),
    ...head, rod([0, 0, 7.4], [0.1, 0, 9.8], 1.95, 1.9, M.cloth), cone([0, 0, 7.4], [2.05, 2.05, 0.28], M.leather),
    ball([0.05, 0, 13.7], [1.55, 1.5, 1.4], M.brass), ball([0.6, 0, 13.2], [1.9, 1.5, 0.35], M.leather), rod([1, 0, 15.2], [-2, 0, 13.6], 0.55, 0.7, M.cloth),
    ...arm(-1, [1.5, -2.5, 8.6], [3, -1, 7.8], M.cloth),
    ...(pose === 5
      ? [...arm(1, [0.4, 2.9, 11.6], [1, 2.8, 14], M.cloth), rod([1, 2.8, 14.2], [-0.4, 3.2, 19.4], 0.36, 0.16, M.steel)]
      : pose === 6
        ? [...arm(1, [1.6, 2.8, 9.4], [3.6, 3.4, 8.8], M.cloth), rod([3.8, 3.5, 8.8], [9, 4.2, 6.8], 0.36, 0.16, M.steel)]
        : [...arm(1, [0.5, 2.9, 8.4], [2.2, 2.6, 8.6], M.cloth), rod([2.3, 2.6, 8.8], [2.8, 3, 14.2], 0.34, 0.16, M.steel)]),
  ];
  return [...horse, ...placed(body, [-0.6, 0, z])];
}
export const PEOPLE = { settler, musketeer, pikeman, cavalry };

function flag(x, y, z, high) {
  const cloth = Array.from({ length: 5 }, (_, i) => box([x + 0.9 + i * 1.15, y + Math.sin(i * 1.3) * 0.35, z + high - 1.8 - i * 0.12], [0.65, 0.14, 1.5], M.cloth, { turn: [Math.cos(i * 1.3) * 0.35] }));
  return [rod([x, y, z], [x, y, z + high], 0.26, 0.2, M.wood), ball([x, y, z + high], [0.45, 0.45, 0.45], M.brass), ...cloth];
}
const barrel = (x, y, r = 1.2) => [cone([x, y, 1.4], [r, r, 1.4], M.planks), cone([x, y, 0.8], [r * 1.07, r * 1.07, 0.16], M.dark), cone([x, y, 2.1], [r * 1.07, r * 1.07, 0.16], M.dark)];
const crate = (x, y, s, turn = 0.3) => box([x, y, s], [s, s, s], M.planks, { turn: [turn] });
const pane = (x, y, z, w = 0.85, h = 1.1) => [box([x, y, z], [w + 0.3, 0.12, h + 0.3], M.wood), box([x, y + 0.1, z], [w, 0.12, h], M.glass)];

export function house() {
  return [
    box([0, 0, 0.5], [8, 6.3, 0.5], M.stones), box([0, -0.2, 4.6], [7.4, 5.7, 4.1], M.timbered),
    gable([0, -0.2, 8], [8.7, 7.7, 7.4], M.roof), rod([-8.8, -0.2, 15.3], [8.8, -0.2, 15.3], 0.5, 0.5, M.wood),
    box([4.6, -2.6, 13.2], [1.2, 1.2, 4], M.stones), box([4.6, -2.6, 17.3], [1.45, 1.45, 0.35], M.stones),
    box([-0.6, 5.6, 3], [1.5, 0.3, 2.6], M.wood), box([-0.6, 5.8, 2.9], [1.15, 0.3, 2.3], M.planks), box([-0.6, 6.7, 0.4], [1.9, 0.9, 0.4], M.stones),
    ...pane(-4.6, 5.5, 4.8), ...pane(3.6, 5.5, 4.8), ...barrel(6.4, 7.2, 1), crate(-6.6, 7.2, 1), ...Array.from({ length: 5 }, (_, i) => rod([8.6, -3.6 + i * 1.1, 0.7 + (i % 2) * 1], [8.6 + 2, -3.6 + i * 1.1, 0.7 + (i % 2) * 1], 0.55, 0.55, M.wood)),
  ];
}

export function barracks() {
  const tower = (x, y) => [cone([x, y, 7], [3.4, 3.1, 7], M.stones), cone([x, y, 14.3], [3.7, 3.7, 0.5], M.stones), cone([x, y, 17.4], [4.2, 0.1, 2.9], M.roof), ball([x, y, 20.4], [0.4, 0.4, 0.4], M.brass), box([x, y + 3.15, 9], [0.4, 0.3, 1.2], M.dark)];
  const teeth = Array.from({ length: 6 }, (_, i) => box([-6.4 + i * 2.56, 9.2, 9.8], [0.75, 0.7, 0.9], M.stones));
  return [
    box([0, -3, 5], [11, 7, 5], M.stones), gable([0, -3.4, 10], [11.8, 7.8, 6.6], M.roof), rod([-12, -3.4, 16.5], [12, -3.4, 16.5], 0.5, 0.5, M.wood),
    box([0, 7.4, 4.5], [8.4, 2.5, 4.5], M.stones), ...teeth, ...tower(-10.6, 7.4), ...tower(10.6, 7.4),
    box([0, 9.8, 3.1], [2.7, 0.35, 3.1], M.wood), cone([0, 9.9, 5.9], [2.4, 2.4, 0.35], M.wood, { turn: [0, 0, Math.PI / 2] }), box([0, 10.05, 2.9], [2.1, 0.3, 2.9], M.planks),
    box([-5.2, 10, 5.4], [1.2, 0.12, 2.5], M.cloth), box([5.2, 10, 5.4], [1.2, 0.12, 2.5], M.cloth), box([-5.2, 10.05, 5.6], [0.35, 0.14, 1], M.brass), box([5.2, 10.05, 5.6], [0.35, 0.14, 1], M.brass),
    ...flag(0, -3.4, 16, 9.5), ...barrel(-7, 12, 1.1), crate(6.8, 12.2, 1.1), ...[0, 1, 2].map((i) => rod([12.4 + i * 0.6, 12.4, 0.2], [11.4 + i * 0.8, 10.8, 8], 0.2, 0.18, M.wood)),
  ];
}

export function town() {
  const stall = (x, y, m) => [...[-1, 1].flatMap((a) => [-1, 1].map((b) => rod([x + a * 2.8, y + b * 1.8, 0], [x + a * 2.8, y + b * 1.8, 5 - b * 0.7], 0.22, 0.22, M.wood))), box([x, y, 5.1], [3.4, 2.5, 0.16], m, { turn: [0, 0, -0.35] }), box([x, y + 0.6, 1.3], [2.6, 0.9, 1.3], M.planks), ...[-1.6, 0, 1.6].map((d, i) => ball([x + d, y + 0.6, 2.9], [0.75, 0.7, 0.55], [M.nugget, M.plain("#a8324a"), M.leaves("#6d9a3a")][i]))];
  return [
    box([0, -1, 0.5], [18, 14.2, 0.5], M.stones), box([0, -5, 6.5], [15, 7.5, 6], M.timbered), box([0, -5, 2.2], [15.2, 7.7, 1.8], M.stones),
    gable([0, -5, 12.2], [16.6, 9.8, 9.4], M.roof), rod([-16.8, -5, 21.4], [16.8, -5, 21.4], 0.6, 0.6, M.wood),
    box([0, 3.4, 6.8], [5.2, 4.6, 6.6], M.timbered), box([0, 3.4, 2.2], [5.4, 4.8, 1.8], M.stones), gable([0, 3.2, 13], [6, 6.6, 6.6], M.roof, { turn: [Math.PI / 2] }),
    box([0, -4.6, 21], [3.7, 3.7, 7], M.timbered), box([0, -4.6, 28.2], [4.3, 4.3, 0.45], M.wood), spire([0, -4.6, 28.5], [4.9, 4.9, 9], M.roof), ball([0, -4.6, 37.6], [0.6, 0.6, 0.9], M.brass),
    box([0, -0.8, 24.6], [1.6, 0.25, 1.8], M.dark), ball([0, -0.6, 24.6], [1.05, 0.8, 1.15], M.brass),
    box([0, 8.1, 3.6], [2.4, 0.3, 3.2], M.wood), box([0, 8.3, 3.4], [1.95, 0.3, 2.8], M.planks), box([0, 9.6, 0.8], [3.2, 1.5, 0.5], M.stones), ...pane(0, 8.05, 10, 1, 1.2),
    ...[-12.6, -8.6, 8.6, 12.6].flatMap((x) => pane(x, 2.6, 8, 1, 1.4)), box([-3.9, 8.15, 8.8], [0.75, 0.12, 2.6], M.cloth), box([3.9, 8.15, 8.8], [0.75, 0.12, 2.6], M.cloth),
    ...stall(-12.2, 8.4, M.cloth), ...stall(12, 8.6, M.cloth), ...flag(-17.6, 12.4, 0, 15), ...flag(16.4, 13.2, 0, 14),
    ...barrel(-6.8, 11.6), ...barrel(-4.6, 13), crate(7, 12.4, 1.4), crate(8.6, 14, 1, 0.8), crate(7, 12.4, 1.4),
  ];
}

export function scaffold(half, high) {
  const poles = [-1, -0.33, 0.33, 1].map((k) => k * half);
  return [
    ...poles.map((x) => rod([x, half * 0.95, 0], [x, half * 0.95, high], 0.32, 0.28, M.wood)), ...[-1, 1].map((k) => rod([k * half, -half * 0.8, 0], [k * half, -half * 0.8, high], 0.32, 0.28, M.wood)),
    ...[0.5, 0.95].flatMap((k) => [rod([-half, half * 0.95, high * k], [half, half * 0.95, high * k], 0.26, 0.26, M.wood), rod([-half, -half * 0.8, high * k], [-half, half * 0.95, high * k], 0.26, 0.26, M.wood), rod([half, -half * 0.8, high * k], [half, half * 0.95, high * k], 0.26, 0.26, M.wood)]),
    rod([-half, half * 0.95, 0.3], [-half * 0.33, half * 0.95, high * 0.95], 0.2, 0.2, M.wood), rod([half, half * 0.95, 0.3], [half * 0.33, half * 0.95, high * 0.95], 0.2, 0.2, M.wood),
    crate(-half * 0.6, half * 1.12, half * 0.1), crate(half * 0.2, half * 1.15, half * 0.08, 0.9),
  ];
}

const between = (seed, i, low, high) => low + (high - low) * hash(seed, i, 77);
function pine(x, y, high, seed) {
  const green = M.leaves(["#3f6b34", "#49763a", "#37602f"][seed % 3]);
  return [rod([x, y, 0], [x, y, high * 0.5], 0.8, 0.5, M.wood), ...[0, 1, 2, 3].map((i) => cone([x, y, high * (0.3 + i * 0.19)], [high * (0.27 - i * 0.05), 0.15, high * 0.17], green, { lump: 0.75 }))];
}
function oak(x, y, high, seed) {
  const green = M.leaves(["#5d8a35", "#4f7d30", "#6c9438"][seed % 3]), r = high * 0.24;
  return [rod([x, y, 0], [x + 0.3, y, high * 0.6], 1, 0.6, M.wood), ...Array.from({ length: 7 }, (_, i) => {
    const a = i * 2.4, far = i ? r * 0.85 : 0;
    return ball([x + Math.cos(a) * far, y + Math.sin(a) * far, high * (0.62 + 0.24 * hash(seed, i)) + (i ? 0 : r * 0.5)], [r * 0.85, r * 0.85, r * 0.75], green, { lump: 0.8 });
  })];
}
export const WOODS = 4;
export function trees(variant) {
  const spots = [[[-5, -4], [4.6, -5.4], [-1, 2.4], [6, 3.6], [-6.4, 5.4]], [[-4.6, -5], [5, -3], [-5.6, 3.6], [2.4, 5]], [[0, -5.6], [-6, -1.4], [6, 0], [-1.4, 5]], [[-5, -5], [3, -5.6], [6.4, 0.6], [-6, 2.4], [0.6, 4.4]]][variant];
  return [...spots.flatMap(([x, y], i) => ((variant * 3 + i) % 5 < 2 + (variant % 2) ? oak(x, y, between(variant, i, 13, 17), i + variant) : pine(x, y, between(variant, i, 16, 22), i + variant))), ball([2, 7.6, 0.5], [1.6, 1.1, 0.9], M.leaves("#55803a"), { lump: 0.5 })];
}
export function berries() {
  const bush = (x, y, r, seed) => [...Array.from({ length: 5 }, (_, i) => ball([x + Math.cos(i * 1.7 + seed) * r * 0.5, y + Math.sin(i * 1.7 + seed) * r * 0.5, r * (0.55 + 0.25 * hash(seed, i))], [r * 0.7, r * 0.7, r * 0.62], M.leaves("#4f8238"), { lump: 0.6 })),
    ...Array.from({ length: 13 }, (_, i) => { const a = hash(seed, i, 3) * 6.283, k = 0.35 + 0.75 * hash(seed, i, 4); return ball([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, r * (1.42 - 0.72 * k * k)], [0.72, 0.72, 0.72], M.plain(i % 3 ? "#c22650" : "#8d2bb0", 0.7)); })];
  return [...bush(-3.2, -5, 4.6, 1), ...bush(5, -2.6, 4.4, 2), ...bush(-5.2, 2.6, 4.2, 3), ...bush(2, 4.6, 4.9, 4), ...bush(7.4, 6, 2.6, 5)];
}
export function gold() {
  const stone = M.rock("#8d8069");
  return [[-3.4, -2.6, 5], [4, -3.2, 4.4], [0.4, 3.4, 4.6], [-6.4, 4, 2.6], [6.6, 4, 2.8]].flatMap(([x, y, r], k) => [ball([x, y, r * 0.35], [r, r * 0.86, r * 0.95], stone, { lump: 0.95 }),
    ...Array.from({ length: 8 }, (_, i) => { const a = hash(k, i, 5) * 6.283, h = 0.2 + 0.75 * hash(k, i, 6), s = 0.5 + 0.7 * hash(k, i, 7), c = Math.sqrt(1 - h * h); return box([x + Math.cos(a) * r * c, y + Math.sin(a) * r * 0.86 * c, r * 0.35 + r * 0.95 * h], [s, s * 0.8, s * 0.8], M.nugget, { turn: [a, h, i], round: 0.2 }); })]);
}
export function rocks(columns, rows) {
  const [a, b] = [columns * 5, rows * 5], out = [], stone = M.rock("#8f8a7c");
  for (let i = 0; i < columns * rows * 1.5; i++) {
    const r = between(columns * 9 + rows, i, 3.4, 7);
    const x = between(i, columns, r * 0.8 - a, a - r * 0.8), y = between(i, rows + 20, r * 0.8 - b, b - r * 0.8);
    out.push(ball([x, y, r * 0.25], [r, r * 0.9, r * (0.8 + 0.7 * hash(i, 3))], stone, { lump: 1.5, turn: [i] }));
  }
  return [...out, ball([a * 0.7, b * 0.85, 0.3], [1.7, 1.2, 1.1], M.leaves("#5c7f3a"), { lump: 0.5 })];
}

// Pictures for buttons and the stock.
const sword = (turn) => placed([rod([0, 0, 0], [0, 0, 15], 0.75, 0.3, M.steel), rod([-2.6, 0, 0], [2.6, 0, 0], 0.55, 0.55, M.brass), rod([0, 0, 0], [0, 0, -3.6], 0.6, 0.6, M.leather), ball([0, 0, -4.1], [0.9, 0.9, 0.9], M.brass)].map((o) => ({ ...o })), [0, 0, 0]).map((o) => tilt(o, turn));
function tilt(o, a) {
  const f = ([x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a) + 7];
  const g = ([x, y, z]) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)];
  return o.kind === 2 ? { ...o, at: f(o.at), from: f(o.from), axis: g(o.axis) } : { ...o, at: f(o.at) };
}
export const ICONS = {
  army: () => [...placed(sword(0.7), [-4.4, 1, 0]), ...placed(sword(-0.7), [4.4, 0, 0])],
  idle: () => [...[0, 1.05, 2.1].flatMap((a) => [rod([Math.cos(a) * 5, Math.sin(a) * 4, 0.7], [-Math.cos(a) * 5, -Math.sin(a) * 4, 1.6], 0.95, 0.8, M.wood)]), ...[[0, 0, 3.4, 2.6, 3.6, "#ff8a1e"], [-1.8, 0.8, 2.6, 1.6, 2.6, "#ff6a14"], [1.7, 1, 2.8, 1.5, 3, "#ff7a18"], [0, 1.7, 2.8, 1.5, 2.6, "#ffd84a"], [0, 1, 6.6, 1, 2.6, "#ffb02e"]].map(([x, y, z, r, h, c]) => ball([x, y, z], [r, r, h], M.glow(c), { lump: 0.4 })), ...Array.from({ length: 9 }, (_, i) => ball([Math.cos(i * 0.7) * 6.3, Math.sin(i * 0.7) * 5.2, 0.7], [1.25, 1.1, 1], M.rock("#8f8a7c"), { lump: 0.3 }))],
  retreat: () => [rod([-4, 0, 0], [-4, 0, 17], 0.55, 0.45, M.wood), ball([-4, 0, 17.2], [0.8, 0.8, 0.8], M.brass), ...Array.from({ length: 9 }, (_, i) => box([-3 + i * 1.15, Math.sin(i * 0.9) * 0.8, 12 - i * 0.15], [0.75, 0.2, 3.6], M.plain("#f2ecdc"), { turn: [Math.cos(i * 0.9) * 0.45] }))],
  ship: () => [ball([0, 0, 2.4], [9, 2.9, 2.9], M.planks), box([0, 0, 3.6], [8, 2.4, 0.9], M.planks, { round: 0.3 }), box([-6.4, 0, 5.6], [2.3, 2.3, 1.7], M.planks, { round: 0.2 }), rod([7, 0, 4.6], [12, 0, 7.4], 0.35, 0.2, M.wood),
    ...[[-4.4, 15], [1.6, 17.5]].flatMap(([x, h]) => [rod([x, 0, 3], [x, 0, h + 2], 0.4, 0.3, M.wood), box([x + 0.7, 0.8, h - 4], [2.3, 0.3, 3], M.sail, { round: 0.35, turn: [0.25] }), box([x + 0.6, 0.6, h + 0.9], [1.6, 0.25, 1.1], M.sail, { round: 0.3, turn: [0.25] })]), box([7.2, 0.5, 9.4], [1.1, 0.2, 2.5], M.sail, { round: 0.3, turn: [0, 0.3] }),
    ...[-3, 0, 3].map((x) => box([x, 2.7, 3.1], [0.5, 0.3, 0.5], M.dark)), box([-3, 0, 20], [1.4, 0.15, 0.8], M.cloth)],
  food: () => [cone([0, 0, 1.8], [3.6, 5, 1.8], M.thatch), ...Array.from({ length: 17 }, (_, i) => ball([Math.cos(i * 2.4) * Math.sqrt(i) * 1.05, Math.sin(i * 2.4) * Math.sqrt(i) * 0.95, 5.2 - i * 0.11], [1.3, 1.3, 1.3], M.plain(i % 3 ? "#d02c50" : "#8d2bb0", 0.8)))],
  wood: () => placed([[-3.2, 1.7], [0, 1.7], [3.2, 1.7], [-1.6, 4.4], [1.6, 4.4], [0, 7.1]].flatMap(([x, z], i) => [rod([x, -5, z], [x, 4, z], 1.55, 1.55, M.plain("#6f4a2a")), cone([x, 5.2, z], [1.4, 1.4, 0.5], M.plain("#d9ae74"), { turn: [0, 0, Math.PI / 2] })]), [0, 0], 0.75),
  gold: () => Array.from({ length: 9 }, (_, i) => [[0, 0, 0.7], [-3.8, 1, 0.7], [3.8, 1, 0.7], [0, 3, 0.7], [-2, 0.6, 2], [2, 0.6, 2], [0, 1.6, 3.3], [0, 0.2, 2.1], [-2.6, 3.6, 0.7]][i]).map((at) => cone(at, [2.5, 2.3, 0.6], M.nugget)),
  people: () => [...placed(settler(0), [-3.4, 0, 0], 1.3), ...placed(musketeer(0), [3.4, 1, 0], 1.3)],
};
