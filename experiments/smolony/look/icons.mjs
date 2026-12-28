// The small pictures on buttons and in the bar on top: models like all others, turned to the viewer.
import { ball, box, cone, gable, hash, placed, rod, sheet } from "./render.mjs";
import * as M from "./materials.mjs";
import * as P from "./people.mjs";
import * as T from "./models.mjs";

const range = (n) => Array.from({ length: n }, (_, i) => i);
const TAU = Math.PI * 2, red = M.plain("#c4301f", 0.2), leaf = M.leaves("#4f7c31", "#9dba52");
// Something flat that stands in the x-z plane, leaned back so that the camera sees it straight on.
const shown = (shapes, scale = 1, turn = 0) => placed(placed(shapes, [0, 0], [0, turn, 0]), [0, 0, 8], [0, 0, 0.73], scale);
const looking = (shapes, scale, way = 1.0) => placed(shapes, [0, 0], way, scale);
const nuggets = (n, wide) => range(n).map((i) => { const a = i * 2.4, r = wide * Math.sqrt(i / n), s = 1.3 + 0.8 * hash(i, 3); return box([Math.cos(a) * r, Math.sin(a) * r, s * 0.6 + (1 - r / wide) * 3], [s, s * 0.8, s * 0.7], M.nugget, { turn: [i, i * 0.6, 0.3], round: 0.25 }); });
const hourglass = () => [cone([0, 0, 0.8], [4.6, 4.6, 0.8], M.wood), cone([0, 0, 15.2], [4.6, 4.6, 0.8], M.wood), cone([0, 0, 4.8], [3.7, 0.7, 3.2], M.straw), cone([0, 0, 11.2], [0.7, 3.7, 3.2], M.plain("#cfe0e4", 0.9)), ...range(3).map((i) => rod([Math.cos(i * 2.1 + 0.5) * 4, Math.sin(i * 2.1 + 0.5) * 4, 1], [Math.cos(i * 2.1 + 0.5) * 4, Math.sin(i * 2.1 + 0.5) * 4, 15], 0.42, 0.42, M.paleWood))];
const mallet = () => [rod([-4.4, 0, -6.4], [2.4, 0, 3.2], 0.8, 0.7, M.paleWood), rod([-1.6, 0, 6.2], [6.0, 0, 0.8], 2.0, 2.0, M.steel)];
const saw = () => [...range(9).map((i) => box([4.4 - i * 1.05, 0.6, -5.8 + i * 1.2], [0.85, 0.16, 0.62 + 0.13 * i], M.steel, { turn: [0, 0.86, 0] })), rod([-4.6, 0.6, 5.0], [-6.6, 0.6, 3.2], 1.25, 1.1, M.wood)];
const shield = (m = M.emblem) => [ball([0, 0, 0.5], [5.4, 1.1, 7.0], m), ball([0, -0.35, 0.5], [6.4, 0.95, 8.0], M.brass), ball([0, 1.1, 0.5], 1.15, M.brass)];
const crossed = () => [-1, 1].flatMap((s) => placed([rod([0, 0, -8], [0, 0, 7], 0.5, 0.5, M.steel), box([0, 0, 2], [0.95, 0.22, 7.2], M.steel, { round: 0.1 }), box([0, 0, -5.4], [2.5, 0.6, 0.5], M.brass, { round: 0.15 }), rod([0, 0, -8.2], [0, 0, -5.6], 0.66, 0.66, M.leather), ball([0, 0, -8.6], 0.95, M.brass)], [0, s * 0.7], [0, s * 0.68, 0]));
const sheaf = () => [...range(26).flatMap((i) => { const a = i * 2.4, r = Math.sqrt(i / 26), x = Math.cos(a) * r, y = Math.sin(a) * r, h = 11 + 2.5 * hash(i, 1); return [rod([x * 2.6, y * 2.6, 0], [x * 1.4, y * 1.4, 5.5], 0.34, 0.3, M.straw), rod([x * 1.4, y * 1.4, 5.5], [x * 4.4, y * 4.4, h], 0.3, 0.24, M.straw), ball([x * 4.9, y * 4.9, h + 1], [0.75, 0.75, 1.8], M.plain("#e8b840", 0.05), { lump: 0.25 })]; }), cone([0, 0, 5.5], [2.1, 2.1, 0.8], red)];
const drum = () => [cone([0, 0, 4.6], [5.0, 5.0, 3.8], M.cloth), cone([0, 0, 0.9], [5.4, 5.4, 0.7], M.brass), cone([0, 0, 8.4], [5.4, 5.4, 0.7], M.brass), cone([0, 0, 9.1], [4.9, 4.9, 0.3], M.white), ...range(9).map((i) => { const a = i * TAU / 9, b = (i + 0.5) * TAU / 9; return rod([Math.cos(a) * 5.1, Math.sin(a) * 5.1, 1.4], [Math.cos(b) * 5.1, Math.sin(b) * 5.1, 7.8], 0.26, 0.26, M.white); }), rod([-5, 1, 10.2], [5, -1.5, 11.4], 0.42, 0.42, M.paleWood), ball([5.4, -1.6, 11.4], 0.8, M.paleWood), rod([-4, -2, 11.2], [5, 2, 10.2], 0.42, 0.42, M.paleWood), ball([5.4, 2.2, 10.2], 0.8, M.paleWood)];
const scroll = () => [box([0, 0, 0], [5.0, 0.35, 6.2], M.parchment), rod([-5.6, 0, 6.8], [5.6, 0, 6.8], 1.05, 1.05, M.plain("#e2cb97")), rod([-5.6, 0, -6.8], [5.6, 0, -6.8], 1.05, 1.05, M.plain("#e2cb97")), cone([2.6, 0.7, -3.6], [1.75, 1.75, 0.4], red, { turn: [0, 0, Math.PI / 2] }), box([3.2, 0.6, -6.0], [0.5, 0.12, 1.6], red)];
const arrow = () => [...range(9).map((i) => { const a = -0.5 + i * 0.36, b = a + 0.38, r = 5.0; return rod([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(b) * r, 0, Math.sin(b) * r], 1.35, 1.35, M.straw); }), cone([-5.6, 0, -2.6], [3.6, 0.1, 2.7], M.straw, { turn: [0, Math.PI - 0.15, 0] })];
const ship = () => {
  const hull = range(7).flatMap((i) => [0, 1, 2].map((k) => ball([-7.5 + i * 2.6, 0, 3.6 - k * 1.0 + 0.09 * (i - 3) ** 2], [2.5, 2.7 - k * 0.55 - 0.11 * (i - 3) ** 2, 0.95], k === 1 ? M.straw : M.wood)));
  const mast = (x, high, wide) => [rod([x, 0, 3], [x, 0, high], 0.4, 0.28, M.wood), ...[0, 1].flatMap((k) => { const z = high - 4.6 - k * 5.4, w = wide * (0.75 + 0.25 * k); return [ball([x + 0.7, 0.8, z], [w, 0.75, 2.5], M.sail), rod([x - w, 0.3, z + 2.6], [x + w, 0.3, z + 2.6], 0.24, 0.24, M.wood)]; })];
  return [...hull, box([-8.8, 0, 6.6], [2.0, 2.0, 1.5], M.wood, { round: 0.2 }), rod([8.4, 0, 5], [14, 0, 8.4], 0.36, 0.2, M.wood), ...mast(-6, 17, 3.0), ...mast(0.4, 20.5, 3.7), ...mast(6.4, 16.5, 2.9), box([1.9, 0, 21.4], [1.7, 0.14, 0.95], M.cloth), box([-7.6, 0, 18], [1.4, 0.14, 0.8], M.cloth)];
};
const basket = () => [cone([0, 0, 2.6], [3.6, 4.9, 2.6], M.straw), ...range(5).map((i) => cone([0, 0, 0.6 + i], [3.75 + i * 0.27, 3.75 + i * 0.27, 0.16], M.leather)), ...range(19).map((i) => { const a = i * 2.4, r = 4.0 * Math.sqrt(i / 19); return ball([Math.cos(a) * r, Math.sin(a) * r, 6.9 - r * 0.32], 1.25, M.plain("#c62548", 0.5)); }), ball([3.3, 1.8, 7.0], [1.6, 0.9, 0.35], leaf, { turn: [0.6, -0.4, 0] }), ball([-3.2, -1.6, 7.4], [1.6, 0.9, 0.35], leaf, { turn: [2.6, -0.5, 0] })];
const logs = () => [[-2.7, 0], [2.7, 0], [0, 4.2]].flatMap(([y, z], i) => [rod([-6 + i * 0.6, y, z + 2.4], [6 - i * 0.7, y, z + 2.4], 2.4, 2.35, M.bark), cone([8.1 - i * 0.7, y, z + 2.4], [2.1, 2.1, 0.35], M.endGrain, { turn: [0, Math.PI / 2, 0] })]);
const small = (make, k = 2) => make().frames(k);

// Name, the shapes, how large, and how far down the middle of the model shows in 20 by 24 units.
export const ICONS = {
  settler: [() => looking(P.settler.walk(P.WALK), 1.32), 20.5], musketeer: [() => looking(P.musketeer.walk(P.WALK), 1.24), 20.5], pikeman: [() => looking(P.pikeman.walk(P.WALK), 1.02), 21], ranger: [() => looking(P.ranger.walk(P.WALK), 1.2), 20.5], cavalry: [() => looking(P.cavalry.walk(P.WALK), 0.92, 0.75), 20],
  house: [() => placed(small(T.house), [-0.6, 0], 0, 0.46), 17], barracks: [() => placed(small(T.barracks), [0, 0], 0, 0.42), 17.5], foundry: [() => placed(small(T.foundry), [0.4, 0], 0, 0.4), 18], blockhouse: [() => placed(small(T.blockhouse), [0, 0], 0, 0.46), 19], farm: [() => placed(small(T.farm), [0.6, 0], 0, 0.3), 16.5],
  build: [() => shown([...mallet(), ...saw()], 1.05), 18], train: [() => placed(drum(), [0, 0], 0.2, 1.2), 17.5], charter: [() => shown(scroll(), 1.15), 18], growers: [() => placed(sheaf(), [0, 0], 0, 1.18), 19],
  militia: [() => shown([...crossed(), ...placed(shield(), [0, 2])], 1.02), 18], army: [() => shown(crossed(), 1.12), 17.5], idle: [() => placed(hourglass(), [0, 0], 0.3, 1.08), 19], retreat: [() => shown(arrow(), 1.05), 18.5],
};
export const SHIP = () => placed(ship(), [-1, 0], 0.25, 0.98);
export const GOODS = { food: () => placed(basket(), [0, 0], 0, 1.08), wood: () => placed(logs(), [-0.8, 0], 0.55, 0.92), gold: () => nuggets(18, 5.4), people: () => placed([...P.settler.walk(P.WALK)], [0, 0, -7.5], 1.15, 1.45) };
export const COVER = () => shown(shield(), 1.0);
export const BALL = () => [ball([0, 0, 1.4], 1.4, M.iron)];
