// The puddings and everything they can bump into, built from shapes. One unit is one unit of the game.
import { ball, bent, box, clamp, cone, hash, linear, mix, noise, pattern, placed, plain, ring, rod, shape, smooth } from "./render.mjs";

const TAU = Math.PI * 2, range = (n) => Array.from({ length: n }, (_, i) => i);
const white = plain("#ffffff", { gloss: 0.9, grain: 0 }), black = plain("#241a1c", { gloss: 0.9, grain: 0 }), pink = plain("#f58a8a", { grain: 0, soft: 0.6 });
const steel = plain("#c3ccd4", { gloss: 1, grain: 0.05 }), brass = plain("#dba63c", { gloss: 0.9 }), wood = pattern((p) => mix(linear("#c98d4f"), linear("#8f5a2e"), 0.5 + 0.5 * Math.sin(p[1] * 1.1 + 5 * noise(p[0] * 0.12, p[1] * 0.35, p[2] * 0.3))), { gloss: 0.15 });
const cream = plain("#fff3df", { soft: 0.8, gloss: 0.35, grain: 0.03 });

// ---- Puddings: 26 across. `mood`: 0 happy, 1 diving, 2 hurt, 3 asleep
const drips = (a) => 3.2 + 1.9 * Math.sin(a * 5 + 1) + 1.1 * Math.sin(a * 8 + 2.4);
function body(custard, caramel, top) {
  const at = (x, y, z) => {
    const a = Math.atan2(z, x), t = clamp((y + 10.5) / 20), r = 13.4 - 4.0 * t + 0.42 * Math.cos(a * 14) * (1 - t * 0.4);
    const p = (Math.hypot(x, z) - r + 2.4) * 0.97, q = Math.abs(y + 0.5) - 10 + 2.4;
    let d = Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - 2.4;
    if (top) d -= 0.55 * smooth(-0.6, 0.8, y - 9 + drips(a));
    return d * 0.9;
  };
  return shape(at, [0, 0, 0], 17, (p) => (top && p[1] - 9 + drips(Math.atan2(p[2], p[0])) > 0 ? caramel(p) : custard(p)));
}
function face(mood) {
  const eye = (s) => {
    const x = 2.6 + s * 4.3, y = -0.2;
    if (mood === 2) return [[-1, 1], [1, 1]].map(([a, b]) => rod([x - 1.6, y - 1.6 * a * b, 12.9], [x + 1.6, y + 1.6 * a * b, 12.9], 0.55, 0.55, black));
    if (mood === 3) return bent([[x - 1.9, y, 12.7], [x, y - 1.1, 13.2], [x + 1.9, y, 12.7]], 0.5, 0.5, black);
    return [ball([x, y, 11.1], [2.75, 3.1, 2.2], white), ball([x + 0.75, y - (mood === 1 ? 0.8 : 0), 12.6], [1.55, 1.8, 1], black), ball([x + 0.2, y + 0.9, 13.5], 0.5, white),
      ...(mood === 1 ? [rod([x - 2.6 * s, y + 3.6, 12.4], [x + 2.4 * s, y + 4.4, 12], 0.75, 0.6, black)] : [])];
  };
  const mouth = mood === 2 ? [ball([2.8, -5.8, 12.6], [1.7, 1.9, 1], black)]
    : mood === 1 ? bent([[0.9, -5.6, 13], [2.8, -5.2, 13.2], [4.9, -5.7, 12.8]], 0.55, 0.55, black)
    : mood === 3 ? [ball([2.8, -5.4, 12.8], [0.9, 0.8, 0.8], black)]
    : [ball([2.7, -5.2, 12.2], [2.9, 2.2, 1.3], plain("#7a2230", { grain: 0 })), ball([2.7, -6.3, 12.8], [1.7, 0.9, 0.9], pink), box([2.7, -3.3, 12.9], [3.2, 1, 1.2], CUSTARD, { round: 0.6 })];
  return [eye(-1), eye(1), mouth, ball([-5.4, -4, 11.5], [1.9, 1.2, 0.8], pink), ball([10, -4, 8.4], [1.4, 1.2, 1.2], pink)];
}
const CUSTARD = plain("#ffd667", { soft: 1, gloss: 0.5, grain: 0.03 }), CARAMEL = plain("#a34a12", { soft: 0.5, gloss: 1, grain: 0.04 });
export const pudding = (turn, mood, cherry) => placed([body(CUSTARD, CARAMEL, true), face(mood), cherry ? placed(CHERRY(4.6), [0, 12.4, 0]) : []], [0, 0, 0], [turn]);
const CHERRY = (r) => [ball([0, r * 0.8, 0], [r, r * 0.92, r], plain("#d3122e", { gloss: 1, soft: 0.4, grain: 0.02 })), ...bent([[0, r * 1.4, 0], [r * 0.2, r * 2.4, 0], [r * 0.9, r * 3.3, 0]], r * 0.11, r * 0.14, plain("#5d7a2c"))];
// A leftover takes the color of its entity. It is asleep, and wrapped in film.
const DYE = plain("#ececec", { soft: 0.5, gloss: 0.6, grain: 0.02, dyed: true }), DYE2 = plain("#8d8d8d", { soft: 0.4, gloss: 1, grain: 0.03, dyed: true });
export const leftover = (turn) => placed([body(DYE, DYE2, true), face(3).slice(0, 3)], [0, 0, 0], [turn]);

// ---- On the ground. They stand at y = 0
const antBrown = plain("#7a3222", { gloss: 0.7 });
export const ant = (i) => {
  const a = (i / 4) * TAU, leg = (x, s, k) => bent([[x, 6, s * 2], [x + 1 + Math.sin(a + k) * 2, 8.4, s * 5], [x + 2 * Math.sin(a + k), 0.4, s * 6]], 0.65, 0.45, antBrown);
  return [ball([-7.5, 7, 0], [5.4, 4.6, 4.6], antBrown), ball([0, 6.6, 0], [3.6, 3, 3], antBrown), ball([7.4, 9, 0], [4.8, 4.6, 4.4], antBrown),
    [-1, 1].flatMap((s) => [-2.5, 0.4, 3].map((x, n) => leg(x, s, n * 2.1 + (s > 0 ? 0 : 3)))),
    [0, 1].flatMap((s) => [ball([8 + s * 3.2, 10.2, 3.4 - s * 0.6], [1.6, 2, 1.2], white), ball([8.6 + s * 3.2, 10.2, 4.4 - s * 0.5], [0.8, 1, 0.6], black)]),
    bent([[8, 13, 1.5], [9.5, 16, 2.4], [12, 17, 3]], 0.45, 0.6, antBrown), bent([[7, 13, -1], [7.5, 16.4, -1], [9.5, 18, -1.5]], 0.45, 0.6, antBrown),
    // It carries a crumb of cake, and wears a bib.
    box([-6, 14.6, 0], [4.2, 3, 3.6], plain("#f0c987", { grain: 0.5 }), { round: 1.2, turn: [0.2] }), ball([-6, 17.6, 0], [4, 1, 3.4], plain("#f48fb1", { soft: 0.5 }), { turn: [0.2] })];
};
const JELLY = plain("#e8334f", { soft: 1, gloss: 1, grain: 0.02, clear: 0.8 });
export const jelly = () => [shape((x, y, z) => {
  const a = Math.atan2(z, x), t = clamp(y / 23), r = 20.5 - 9 * t * t + 1.5 * Math.abs(Math.cos(a * 4)) * (1 - 0.5 * t), p = Math.hypot(x, z) - r + 3, q = Math.abs(y - 12) - 12 + 3;
  return (Math.hypot(Math.max(p, 0), Math.max(q, 0)) + Math.min(Math.max(p, q), 0) - 3) * 0.75;
}, [0, 0, 0], 31, JELLY), cone([0, 0.8, 0], [24, 24, 0.8], plain("#f6f8ff", { gloss: 0.8 }), { round: 0.6 }), ...[-1, 1].flatMap((s) => [ball([s * 4, 11, 18.4], [1.7, 2.2, 1.4], black), ball([s * 4 - 0.4, 11.9, 19.9], 0.6, white)]), ...bent([[-2.2, 7.4, 20.2], [0, 6.2, 20.8], [2.2, 7.4, 20.2]], 0.55, 0.55, black)];
export const toaster = (up) => [box([0, 13, 0], [18, 12, 9], plain("#58c1c9", { gloss: 0.9, grain: 0.02 }), { round: 5 }), box([0, 24.6, 0], [13.4, 1, 2.4], plain("#2b3a40"), { round: 0.4 }), box([0, 2, 0], [16.6, 2, 8], plain("#33404a"), { round: 1 }),
  box([19, 15 - (up ? 0 : 7), 0], [2, 1.4, 2.6], plain("#fff0d0", { gloss: 0.6 })), ball([-11, 9, 8.6], [2.2, 2.2, 1.2], brass),
  [-1, 1].flatMap((s) => [ball([s * 5, 15, 8.6], [2.6, up ? 3.2 : 1.2, 1.2], white), ball([s * 5 + 0.4, 15, 9.7], [1.2, up ? 1.7 : 0.9, 0.7], black)]), up ? [ball([0, 8.5, 8.8], [3, 2.4, 0.9], black)] : bent([[-3, 8.4, 9.2], [0, 7.6, 9.4], [3, 8.4, 9.2]], 0.6, 0.6, black),
  box([0, up ? 34 : 24, 0], [11, 9, 1.8], pattern((p) => mix(linear("#f3cf8c"), linear("#8d4d1c"), smooth(7.4, 9.4, Math.max(Math.abs(p[0]) * 0.86, Math.abs(p[1]))) * 0.9 + 0.2 * noise(p[0] * 0.8, p[1] * 0.8))), { round: 1.7 })];
export const pepper = () => [cone([0, 2, 0], [9, 8, 2], wood), cone([0, 11, 0], [7.4, 5, 8], wood, { round: 1 }), ball([0, 19.5, 0], [6, 3, 6], wood), cone([0, 24, 0], [4.4, 7.4, 3.6], wood, { round: 1 }), ball([0, 30, 0], [8, 6.4, 8], wood), ball([0, 37.4, 0], 2.4, brass),
  [-1, 1].flatMap((s) => [ball([s * 3, 30.6, 7], [1.9, 2.2, 1.2], white), ball([s * 3 + 0.4, 30.6, 8], [0.9, 1.1, 0.6], black), ...bent([[0, 26.6, 8.2], [s * 3, 27.6, 7.8], [s * 6.4, 25.6, 5.6]], 1.4, 0.4, plain("#4a2f22"))]), ball([0, 27.8, 8.6], [1.7, 1.4, 1.2], plain("#e08a6a", { soft: 0.6 }))];
const fur = pattern((p) => mix(linear("#f09a3e"), linear("#c25f1c"), smooth(0.15, 0.5, Math.sin(p[0] * 0.62 + 1.6 * noise(p[0] * 0.2, p[1] * 0.2, p[2] * 0.2)))), { grain: 0.1 }), pale = plain("#ffe6c4");
export const cat = (awake) => [ball([-8, 13, 0], [28, 13.4, 14], fur, { melt: 5 }), ball([-28, 10, 2], [12, 10, 11], fur, { melt: 5 }), bent([[-36, 5, 6], [-28, 3.4, 15], [-10, 3.4, 17], [-2, 4, 16]], 3.6, 2.6, fur),
  ball([24, 17, 3], [12.4, 11, 11], fur), ball([28, 13, 10.6], [6, 4.4, 4.4], pale), ball([29.5, 15.6, 14.6], [1.7, 1.2, 1], plain("#e8788a", { gloss: 0.6 })),
  [-1, 1].flatMap((s) => [cone([24 + s * 7.6, 28, 2], [4.6, 0.4, 5], fur, { turn: [-s * 0.25], round: 0.3 }), cone([24.4 + s * 7.4, 27.4, 4.2], [2.8, 0.2, 3.4], plain("#f7a9a0"), { turn: [-s * 0.25], round: 0.2 })]),
  awake ? [-1, 1].flatMap((s) => [ball([25 + s * 5, 19.5, 11.5], [2.8, 3.2, 1.8], plain("#d9f06a", { gloss: 0.9 })), ball([25.6 + s * 5, 19.5, 13], [0.8, 2.4, 0.7], black)]) : [-1, 1].map((s) => bent([[25 + s * 5 - 2.6, 19, 12.4], [25 + s * 5, 18, 13.2], [25 + s * 5 + 2.6, 19, 12.4]], 0.55, 0.55, black)),
  [-1, 1].map((s) => [0, 1].map((k) => rod([28 + s * 5, 13 - k * 1.4, 13], [28 + s * 13, 14.6 - k * 4, 13], 0.24, 0.12, white))),
  awake ? [bent([[4, 12, 11], [5, 26, 14], [-6, 40, 14]], 4.6, 5.2, fur), ball([-7, 42, 14], [6.4, 5.6, 5], pale)] : [ball([14, 4, 13], [7, 3.8, 5], pale)]];
export const trolley = () => { const wheel = (x) => [placed([ring([0, 0, 0], [5, 1.5], plain("#3c3440", { gloss: 0.4 })), cone([0, 0, 0], [1.6, 1.6, 1.4], brass), ...range(4).map((i) => rod([0, 0, 0], [Math.cos((i * TAU) / 4) * 5, 0, Math.sin((i * TAU) / 4) * 5], 0.5, 0.5, brass))], [x, 6, 9], [0, 0, Math.PI / 2])];
  return [box([0, 32, 0], [29, 1.6, 11], plain("#fdf3e2", { gloss: 0.6 })), box([0, 29.4, 11], [29, 2.4, 0.6], pattern((p) => linear((Math.floor((p[0] + 60) / 4)) % 2 ? "#e8637f" : "#fff6ea")), { round: 0.4 }), box([0, 14, 0], [27, 1.4, 10], wood),
    [-1, 1].flatMap((s) => [-1, 1].map((k) => rod([s * 26, 6, k * 9], [s * 26, 32, k * 9], 1.1, 1.1, brass))), bent([[-27, 32, 0], [-34, 36, 0], [-38, 44, 0]], 1.3, 1.6, brass), wheel(-21), wheel(21),
    ball([10, 20.5, 3], [6, 5, 5], plain("#7eb6e8", { gloss: 1 })), rod([15, 20, 4], [20, 24, 4], 1.4, 0.9, plain("#7eb6e8", { gloss: 1 })), ball([10, 26, 3], 1.3, brass), cone([-10, 18.6, 3], [5, 6.4, 3], plain("#ffd1dc", { gloss: 0.8 })), cone([-10, 21.8, 3], [5.6, 5.6, 0.4], CARAMEL)]; };
export const jam = () => [shape((x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x / 34, z / 13) + 0.13 * Math.sin(a * 5) + 0.07 * Math.sin(a * 9 + 1); return Math.max((r - 0.86) * 9, Math.abs(y - 1) - 2.2 + 1.2 * r) * 0.6; }, [0, 0, 0], 42, plain("#c2163f", { gloss: 1, soft: 0.7, grain: 0.1 })), ...[[-14, 3, 4], [7, 3.2, 5], [20, 2.8, 0]].map((at, i) => ball(at, [3 - i * 0.4, 2.4, 2.6], plain("#e23a5f", { gloss: 1, soft: 0.8 }))), ball([-2, 2.8, 6], [1.2, 0.9, 1], plain("#f7d987"))];
export const fork = () => [rod([-0.4, -3, 0], [0, 23, 0], 1.7, 1.5, steel), box([0, 26, 0], [6.4, 4, 1.3], steel, { round: 1.3 }), range(4).map((i) => rod([-5.4 + i * 3.6, 27, 0], [-5.4 + i * 3.6, 43, 0], 1.1, 0.55, steel)),
  ball([-7, 0, 2], [6, 2.4, 5], plain("#a98a66", { grain: 0.6 })), ball([6, 0, 3], [7, 2.8, 5], plain("#93754f", { grain: 0.6 }))];
export const kettle = () => [ball([0, 3, 0], [15, 6.5, 12], plain("#8a7a70", { grain: 0.5 })), cone([0, 8, 0], [9, 5.6, 3], plain("#6e5e58", { grain: 0.4 })), cone([0, 10.8, 0], [4, 4, 0.6], black)];

// ---- In the air, around 0, 0
export const gull = (i) => { const up = [1, 0.25, -0.7, 0.1][i], grey = plain("#a9b7c9"), w = plain("#fdfdff", { grain: 0.04 });
  return [ball([0, 0, 0], [10, 6, 6], w), ball([-9.6, 5, 0], [5, 4.8, 4.6], w), cone([-16, 3.6, 0], [2, 0.2, 3.4], plain("#ffab2e", { gloss: 0.6 }), { turn: [Math.PI / 2 + 0.15], round: 0.2 }), ball([-11.6, 6.4, 3.9], [1.7, 2, 1], white), ball([-12.2, 6.2, 4.8], [0.8, 1.1, 0.6], black), rod([-14, 9, 4], [-9.6, 8, 4.6], 0.6, 0.5, black),
    [-1, 1].map((s) => bent([[1, 2, s * 4], [3, 2 + up * 8, s * 9], [7, 2 + up * 14, s * 12]], 3, 1.2, grey)), box([11.4, 1, 0], [4, 1, 3.4], grey, { turn: [0.2] }),
    cone([-9.6, -1.6, 3.2], [4.4, 1.4, 3], plain("#e8637f"), { round: 0.4, turn: [-0.3, 0, 0.35] })]; };
export const whip = () => [ball([0, -4, 0], [27, 8.5, 12], cream, { melt: 5 }), ball([-15, 1, 2], [10, 8, 9], cream, { melt: 5 }), ball([13, 2, 1], [12, 8, 9], cream, { melt: 5 }), ball([-1, 5, 0], [12, 8, 9], cream, { melt: 5 }), ball([1, 11, 0], [6, 4.4, 5], cream, { melt: 4 }), ball([3, 15, 0], [2, 2.4, 2], cream, { melt: 3 }),
  range(9).map((i) => rod([-20 + i * 5 + hash(i) * 2, 2 + hash(i, 2) * 5, 9.5 - hash(i, 5) * 2], [-18.6 + i * 5 + hash(i, 1) * 2, 3 + hash(i, 3) * 5, 10], 0.7, 0.7, plain(["#e8637f", "#58c1c9", "#ffcf4a"][i % 3]))), [-1, 1].map((s) => [ball([s * 3.4 + 1, -2.4, 11.6], [1.1, 1.5, 0.8], black)])];
export const butter = (i) => { const a = [1.1, 0.45, -0.4, 0.45][i], wing = (s) => placed([ball([0, 7, 0], [5.4, 7.4, 0.8], plain("#fff2a6", { soft: 1, gloss: 0.5 })), ball([0, 8.4, 0.5], [2.6, 3.6, 0.7], plain("#ff9e57", { soft: 0.6 }))], [s * 1 - 1, 2, s * 2.5], [0.35 - s * 0.5, 0, s * (1.45 - a)]);
  return [box([0, 0, 0], [8, 3.6, 3.6], plain("#ffd93b", { gloss: 0.6, soft: 0.8 }), { round: 1.2 }), wing(1), wing(-1), [0, 1].flatMap((s) => [ball([-6.2 + s * 3.2, 0.8, 3.6], [1.2, 1.5, 0.7], white), ball([-6.4 + s * 3.2, 0.8, 4.2], [0.6, 0.8, 0.4], black)]), bent([[-6, 3, 1], [-8, 7, 1], [-10.4, 8, 1]], 0.35, 0.6, black)]; };
export const coin = (i) => placed([cone([0, 0, 0], [6.4, 6.4, 1], plain("#ffc52e", { gloss: 1, grain: 0 }), { round: 0.5 }), ring([0, 0.8, 0], [5, 0.55], plain("#ffe27a", { gloss: 1 })), ring([0, -0.8, 0], [5, 0.55], plain("#ffe27a", { gloss: 1 })), [-1, 1].map((s) => ball([0, s * 1, 0], [2.6, 0.7, 2.6], plain("#a3541c", { gloss: 0.8 })))], [0, 0, 0], [0, (i / 8) * Math.PI, Math.PI / 2]);
export const star = (i) => placed(range(5).map((k) => { const a = (k / 5) * TAU + Math.PI / 2; return rod([0, 0, 0], [Math.cos(a) * 6.6, Math.sin(a) * 6.6, 0], 3.4, 1, plain("#fff3a8", { glow: 0.55, gloss: 0.8, soft: 0.8 }), { melt: 2 }); }), [0, 0, 0], [Math.sin((i / 4) * TAU) * 0.2, Math.cos((i / 4) * TAU) * 0.6]);

// ---- The start and the end
export const spoon = (a) => placed([rod([-34, 0, 0], [44, 0, 0], 2.6, 2.2, wood), ball([44, 0, 0], 3.2, wood), shape((x, y, z) => { const k = Math.hypot(x / 15, y / 6, z / 12), out = (k - 1) * 6, inner = Math.hypot(x / 14, (y - 4) / 7, z / 11); return Math.max(out, (1 - inner) * 6, y - 3.4) * 0.8; }, [-44, 1, 0], 19, wood)], [0, 0, 0], a);
export const stand = () => [box([4, 5, 0], [30, 5, 14], pattern((p) => linear(Math.abs(p[1]) < 3.4 && p[0] > 26 ? "#fff6df" : "#c8443c"), { gloss: 0.3 }), { round: 1 }), box([1, 14.6, 0], [26, 4.6, 13], plain("#3f7fa8", { gloss: 0.3 }), { round: 1 }), box([5, 23.4, 0], [22, 4.2, 12], plain("#e9b949", { gloss: 0.3 }), { round: 1 }),
  box([-6, 14.6, 13.2], [12, 1.4, 0.5], plain("#f6e7bd")), box([6, 23.4, 12.2], [9, 1.2, 0.5], plain("#a3541c")), box([0, 5, 14.2], [16, 1.2, 0.5], plain("#ffd98a")),
  cone([6, 30.6, 0], [5, 7.6, 3.2], plain("#fdfaf3", { gloss: 0.9 }), { round: 1 }), ball([6, 38.6, 0], [7, 8.6, 7], plain("#f7dfc6", { gloss: 0.4, soft: 0.5 }))];
export const sundae = () => { const glass = plain("#cfeaf5", { gloss: 1, clear: 0.42 }), scoop = (at, r, c) => ball(at, r, plain(c, { soft: 0.7, grain: 0.35, gloss: 0.2 }));
  return [cone([0, 5, 0], [52, 40, 5], glass, { round: 3 }), cone([0, 40, 0], [9, 13, 34], glass, { round: 3 }), ring([0, 40, 0], [14, 4], glass),
    cone([0, 120, 0], [34, 78, 46], pattern((p) => linear(p[1] < -18 ? "#f27a9b" : p[1] < 4 + 4 * Math.sin(p[0] * 0.1) ? "#fff0d8" : p[1] < 24 ? "#a8e0c0" : "#7a4326"), { soft: 0.7, gloss: 0.9, grain: 0.2 }), { round: 6 }),
    scoop([-34, 184, 6], 42, "#ffd1dc"), scoop([36, 186, 8], 43, "#fff0c4"), scoop([2, 214, -6], 46, "#b9e8c9"), ball([0, 254, 4], [46, 20, 40], cream, { melt: 10 }), ball([4, 274, 2], [30, 18, 28], cream, { melt: 10 }), ball([0, 290, 2], [16, 14, 15], cream, { melt: 9 }),
    range(26).map((i) => rod([-60 + i * 4.8, 200 + 40 * Math.sin(i * 1.7) * 0.5 + (60 - Math.abs(-60 + i * 4.8)) * 0.7, 44 - Math.abs(i - 13) * 1.2], [-56 + i * 4.8, 203 + 40 * Math.sin(i * 1.7) * 0.5 + (60 - Math.abs(-60 + i * 4.8)) * 0.7, 45 - Math.abs(i - 13) * 1.2], 1.6, 1.6, plain(["#e8334f", "#3fa7c9", "#ffcf4a", "#8a5cc9"][i % 4]))),
    placed([box([0, 34, 0], [13, 40, 2.4], pattern((p) => linear((Math.abs(p[0] + p[1]) % 9 < 1.4) || (Math.abs(p[0] - p[1]) % 9 < 1.4) ? "#a8682c" : "#e3ab62")))], [58, 212, -10], [-0.4]),
    [-1, 1].flatMap((s) => [ball([s * 15, 122, 57], [7, 8.6, 3], white), ball([s * 15 - 2, 121, 60], [3.4, 4.6, 1.6], black)]), bent([[-13, 104, 55], [0, 97, 56], [13, 104, 55]], 2, 2, black)]; };
export const cherry = () => CHERRY(17);

// ---- Beside the way, three for each land
const cookie = pattern((p) => { const k = noise(p[0] * 0.25, p[1] * 0.25, 7); return mix(linear("#d9984d"), linear("#b8712f"), smooth(0.3, 0.75, k)); }, { grain: 0.2 }), chip = plain("#54301c", { gloss: 0.4 }), leaf = plain("#69a83e", { grain: 0.5, soft: 0.4 }), leaf2 = plain("#8cc653", { grain: 0.4, soft: 0.4 });
const jar = (fill, lid, h = 22, r = 13, more = {}) => [cone([0, h, 0], [r, r, h], plain(fill, { soft: 0.8, gloss: 1, grain: 0.1, ...more }), { round: 4 }), cone([0, 2 * h + 1.6, 0], [r * 0.86, r * 0.86, 2], plain("#e8f3f6", { gloss: 1 })), cone([0, 2 * h + 5, 0], [r * 0.95, r * 0.95, 3], lid, { round: 1 }), shape((x, y, z) => Math.max(Math.abs(Math.hypot(x, z) - r - 0.1) - 0.4, Math.abs(y) - h * 0.42, Math.abs(x) - r * 0.72, -z) * 0.8, [0, h * 0.95, 0], h + r, plain("#fbf2dc"))];
export const DECOR = [
  // Crumb Meadow: a cookie tree, a broccoli bush, sweet flowers
  () => [rod([0, -1, 0], [1, 34, 0], 3.4, 2.6, wood), rod([0, 22, 0], [-9, 34, 0], 1.8, 1.4, wood), placed([cone([0, 0, 0], [20, 20, 3.4], cookie, { round: 2.6 }), range(9).map((i) => ball([Math.cos(i * 2.4) * (4 + i * 1.6), 3.2, Math.sin(i * 2.4) * (4 + i * 1.6)], [2.4, 1.4, 2.2], chip))], [2, 50, 0], [0.12, 0, Math.PI / 2 - 0.12])],
  () => [rod([0, -1, 0], [0, 12, 0], 5, 5.6, plain("#b9d98a")), rod([0, 8, 0], [-10, 16, 0], 3, 3, plain("#b9d98a")), rod([0, 8, 0], [10, 17, 0], 3, 3, plain("#b9d98a")), range(13).map((i) => ball([-17 + (i % 5) * 8.4 + hash(i) * 3, 19 + Math.floor(i / 5) * 7 + hash(i, 1) * 3, hash(i, 2) * 8], 7.4 - Math.floor(i / 5), i % 2 ? leaf : leaf2))],
  () => [[-9, 17, "#ff7fa2"], [1, 25, "#fff4e0"], [10, 15, "#ffcf4a"]].map(([x, h, c]) => [bent([[x * 0.5, 0, 0], [x, h * 0.6, 0], [x, h, 0]], 0.9, 0.8, leaf), range(6).map((k) => ball([x + Math.cos((k / 6) * TAU) * 4, h + Math.sin((k / 6) * TAU) * 4, 1], [2.7, 2.7, 1.3], plain(c, { soft: 0.5 }))), ball([x, h, 2], [2.4, 2.4, 1.5], plain("#ffb52e")), ball([x + 3, 4, 1], [4, 1.8, 1.6], leaf2, { turn: [0.6] })]),
  // Jam Marsh: a lost jar, raspberry reeds, a strawberry toadstool
  () => placed(jar("#a81d4f", pattern((p) => linear((Math.floor(p[0] / 3 + 90) + Math.floor(p[2] / 3 + 90)) % 2 ? "#fff6ea" : "#d8405f"))), [2, -5, 0], [0.24]),
  () => [[-9, 40, 0.1], [0, 50, 0], [8, 34, -0.1], [15, 44, -0.16]].map(([x, h, lean], n) => placed([rod([0, 0, 0], [0, h, 0], 1, 0.7, plain("#7f9c4d")), range(18).map((i) => ball([Math.cos(i * 2.4) * 2.7, h - 6 + i * 0.72, Math.sin(i * 2.4) * 2.7], 1.8, plain("#d62a5e", { gloss: 0.7, soft: 0.5 }))), bent([[0, 0, 0], [n % 2 ? 5 : -5, h * 0.4, 1], [n % 2 ? 11 : -11, h * 0.62, 2]], 1.5, 0.3, leaf)], [x, -1, n % 2 * 3], [lean])),
  () => [rod([0, -1, 0], [0, 20, 0], 5, 3.6, cream), shape((x, y, z) => { const r = Math.hypot(x, z), k = Math.hypot(r / 20, y / 15) - 1; return Math.max(k * 13, -y - 1 + r * 0.02); }, [0, 19, 0], 23, plain("#e4304b", { gloss: 0.7, soft: 0.4 })), range(12).map((i) => { const a = i * 2.4, e = 0.25 + (i / 12) * 1.1; return ball([Math.cos(a) * Math.cos(e) * 19.6, 19 + Math.sin(e) * 15, Math.sin(a) * Math.cos(e) * 19.6], [1, 1.5, 1], plain("#ffe6a0")); }), range(5).map((i) => ball([Math.cos(i * 1.26) * 5, 34, Math.sin(i * 1.26) * 5], [5, 1.3, 3], leaf, { turn: [0, -i * 1.26] }))],
  // Toast Desert: a slab of toast, a gherkin cactus, butter
  () => { const m = pattern((p) => mix(linear("#f0c67c"), linear("#8a4a1c"), smooth(17, 25, Math.max(Math.abs(p[0]), Math.abs(p[1] - 1) * 0.9) + 2 * noise(p[0] * 0.3, p[1] * 0.3)) * 0.92 + 0.25 * noise(p[0] * 0.7, p[1] * 0.7))); return [box([0, 22, 0], [25, 27, 4], m, { round: 3.6 }), box([17, 11, 8], [19, 15, 3.4], m, { round: 3, turn: [-0.16] })]; },
  () => { const g = pattern((p) => mix(linear("#5f8f35"), linear("#8fb84a"), noise(p[0] * 0.7, p[1] * 0.4, p[2] * 0.7)), { gloss: 0.5 }); return [rod([0, 0, 0], [0, 38, 0], 6.6, 5.6, g), bent([[0, 16, 0], [-13, 17, 0], [-14, 30, 0]], 4, 3.6, g), bent([[0, 22, 0], [12, 23, 0], [13, 35, 0]], 3.7, 3.3, g), range(24).map((i) => ball([Math.cos(i * 2.4) * 6, 3 + i * 1.55, Math.sin(i * 2.4) * 6], 0.9, plain("#c5dd7e"))), ball([1, 44.5, 0], [4, 2.4, 4], plain("#ff86a8", { soft: 0.6 }))]; },
  () => [box([0, 11, 0], [17, 10, 10], plain("#ffdf59", { soft: 0.9, gloss: 0.6 }), { round: 2 }), ball([-4, 1, 6], [21, 2.6, 11], plain("#ffd43b", { soft: 0.9, gloss: 1 }), { melt: 2 }), box([10, 11, 0], [9, 10.6, 10.6], plain("#eef3f7", { gloss: 0.7 }), { round: 1.6 }), box([10, 11, 10.7], [6, 1.6, 0.4], plain("#4b8fc7"))],
  // Ice Cream Alps: a dropped cone, an ice lolly, a pile of scoops
  () => placed([ball([0, 6, 0], 15, plain("#ffc4d6", { soft: 0.7, grain: 0.3 })), cone([0, 32, 0], [13.6, 0.6, 21], pattern((p) => { const a = Math.atan2(p[2], p[0]) * 4; return linear((Math.abs((a + p[1] * 0.42 + 90) % 2) < 0.3) || (Math.abs((a - p[1] * 0.42 + 90) % 2) < 0.3) ? "#a8682c" : "#e3ab62"); }))], [0, 0, 0], [-0.22]),
  () => placed([rod([0, -4, 0], [0, 16, 0], 2.6, 2.6, plain("#ecc58d")), box([0, 36, 0], [11.4, 21, 5], pattern((p) => linear(p[1] > 8 + Math.sin(p[0]) ? "#ff6f91" : p[1] > -6 + Math.sin(p[0] + 2) ? "#ffd05a" : "#5cc6d8"), { gloss: 0.9, soft: 0.8, grain: 0.06 }), { round: 5 })], [0, 0, 0], [0.14]),
  () => [ball([-14, 9, 0], 14, plain("#b9ecd6", { soft: 0.7, grain: 0.3 })), ball([13, 9, 2], 14.6, plain("#fff3d6", { soft: 0.7, grain: 0.3 })), ball([0, 27, 0], 14, plain("#d9c4f4", { soft: 0.7, grain: 0.3 })), ball([0, 36, 0], [11, 7, 11], plain("#6b3a22", { gloss: 1 })), ...CHERRY(3.4).map((o) => placed([o], [0, 42, 0])[0])],
  // The Dark Larder: a glowing jar, cheese, a candle
  () => jar("#ffb347", brass, 20, 12, { glow: 0.75 }),
  () => [shape((x, y, z) => Math.max(Math.abs(y) - 12, x * 0.42 + Math.abs(z) * 0.9 - 9, -x - 20) * 0.85, [0, 11, 0], 32, pattern((p) => linear("#f7c23f"), { soft: 0.6, gloss: 0.3 }), { turn: [0, -0.5] }), [[-8, 14, 13], [4, 8, 13], [-4, 5, 14], [10, 16, 9]].map((at, i) => ball(at, 3.4 - i * 0.4, plain("#d9962a")))],
  () => [cone([0, 1.4, 0], [15, 16, 1.4], brass), cone([0, 17, 0], [6.4, 6, 15], plain("#fff1d6", { soft: 1, glow: 0.12 })), ball([-5, 22, 4], [1.8, 6, 1.8], plain("#fff1d6", { soft: 1 })), rod([0, 32, 0], [0, 35, 0], 0.5, 0.5, black), ball([0, 40, 0], [3, 5.6, 3], plain("#ffc23f", { glow: 1.8 })), ball([0, 38.6, 1.6], [1.6, 3, 1.8], plain("#fff6c8", { glow: 2 }))],
];
export const sign = () => [rod([0, -2, 0], [0, 30, 0], 2, 1.8, wood), box([2, 40, 2], [48, 9, 1.8], plain("#f3d9a6", { grain: 0.2 }), { round: 1.6, turn: [0.03] }), rod([-44, 48, 3], [48, 50, 3], 0.7, 0.7, wood)];

// ---- What the shop sells
export const ICONS = [
  () => placed([rod([-4, 0, 0], [20, 0, 0], 1.9, 1.5, wood), ball([20, 0, 0], 2.4, wood), ball([-11, 0, 0], [9, 7, 3], wood), ball([-11, 0, 3], [6.6, 4.8, 1.2], plain("#7a4a25"))], [2, -2, 0], [0.8], 0.9),
  () => [placed(jelly(), [0, -13, 0], 0, 0.75), [-1, 1].map((s) => bent([[s * 17, -8, 0], [s * 20, 0, 0], [s * 17, 8, 0]], 0.9, 0.9, plain("#ffffff")))],
  () => [box([0, 0, 0], [10, 16, 8], plain("#8fd0dd", { gloss: 0.8 }), { round: 3 }), box([0, 5, 8.4], [10, 0.5, 0.4], plain("#3c6b78")), rod([-6.6, -1, 9], [-6.6, -7, 9], 0.9, 0.9, steel), rod([-6.6, 8, 9], [-6.6, 12, 9], 0.9, 0.9, steel), [0, 1].flatMap((s) => [ball([1 + s * 4.4, 9.4, 8.6], [1.1, 1.5, 0.6], black)])],
  () => placed([cone([0, -4, 0], [7, 7, 11], plain("#e8637f", { gloss: 0.9 }), { round: 1 }), cone([0, 9, 0], [7, 3, 2], steel), rod([0, 10, 0], [0, 16, 0], 1.8, 1.2, plain("#fff")), box([0, -4, 6.6], [5, 5, 0.8], cream, { round: 0.7 }), ball([2, 19, 0], [4, 3, 4], cream), ball([4, 22, 0], [2.4, 2, 2.4], cream)], [-2, -4, 0], [-0.35]),
  () => placed([shape((x, y, z) => { const h = 6 - (x * x + z * z) * 0.028 + 1.2 * Math.sin(Math.atan2(z, x) * 6) * Math.hypot(x, z) / 16; return Math.max(Math.abs(y - h) - 0.6, Math.abs(x) - 15, Math.abs(z) - 10) * 0.55; }, [0, 0, 0], 22, pattern((p) => linear((Math.floor(p[0] / 4 + 40) + Math.floor(p[2] / 4 + 40)) % 2 ? "#ffffff" : "#e8637f"))), [-1, 1].map((s) => rod([s * 13, 0, 5], [s * 2, -12, 0], 0.4, 0.4, plain("#8a6a4a")))], [0, 1, 0], [0, 0, 0.35]),
  () => [shape((x, y, z) => { const w = 12 * Math.sqrt(clamp((y + 16) / 20)) ; return Math.max(Math.abs(x) - w, Math.abs(y) - 14, Math.abs(z) - 3 + x * x * 0.012) * 0.6; }, [0, 0, 0], 20, plain("#d98a2b", { gloss: 1, soft: 0.6 })), ball([0, 2, 3], [5, 5, 1.6], plain("#fff3df", { gloss: 0.8 }))],
];
