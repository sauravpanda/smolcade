// The toys, the noises and the sleeper of Five More Minutes, built from solid shapes and lit by the
// renderer of Smolony. X points right, y towards the viewer, z up. A patch is 40 wide and 40 / DOWN deep.
import { ball, box, cone, placed, rod } from "../../smolony/look/render.mjs";
import * as M from "../../smolony/look/materials.mjs";

const range = (n) => Array.from({ length: n }, (_, i) => i);
const TAU = Math.PI * 2, { sin, cos, abs, PI } = Math;
const hex = (text) => [1, 3, 5].map((i) => (parseInt(text.slice(i, i + 2), 16) / 255) ** 2);
const paint = (color, gloss = 0.3, much = 0.1) => M.plain(color, gloss, much);
const glow = (color, k = 1) => { const c = hex(color); return (out) => { for (let i = 0; i < 3; i++) out[i] = c[i] * k; return -1; }; };
const clear = (color, dark = 0.5) => { const c = hex(color); return (out, p, n) => { const k = dark + 0.9 * Math.max(0, n[2] * 0.6 + n[1] * 0.4) + 0.5 * Math.max(0, -n[0]); for (let i = 0; i < 3; i++) out[i] = c[i] * k; return 1; }; };
// Bands of two colors across the length of a shape.
const bands = (a, b, wide, axis = 2) => { const p1 = hex(a), p2 = hex(b); return (out, p) => { const c = Math.floor(p[axis] / wide + 100) % 2 ? p1 : p2; for (let i = 0; i < 3; i++) out[i] = c[i] * (0.94 + 0.12 * Math.sin(p[2] * 5)); return 0.03; }; };

const WHITE = paint("#fbf6ea", 0.25), BLACK = paint("#1c1826", 0.6), SHINE = glow("#ffffff"), WOOD = paint("#b5783f", 0.2, 0.35), DARKWOOD = paint("#6f4527", 0.2, 0.3);
const BRASS = paint("#f0b93c", 0.9), STEEL = paint("#b8c2cf", 0.9), IRON = paint("#5c6373", 0.6), RED = paint("#e2473f", 0.4), PINK = paint("#f58bb0", 0.3), TEAL = paint("#2fa79b", 0.35);
const NAVY = paint("#34468c", 0.4), PURPLE = paint("#8b57c9", 0.4), GREEN = paint("#5fb84e", 0.3), ORANGE = paint("#f58a2c", 0.4), YELLOW = paint("#ffd23f", 0.4), CREAM = paint("#f4e3c0", 0.2), BLUE = paint("#3f86e0", 0.4);

// Two eyes on the front of something at x, y, z. `cross` gives them brows that mean it.
const eyes = (x, y, z, gap, r, look = 0, cross = 0) => [-1, 1].flatMap((s) => [ball([x + s * gap, y, z], [r, r * 0.6, r * 1.15], WHITE), ball([x + s * gap + look * r * 0.35, y + r * 0.45, z - r * 0.1], [r * 0.52, r * 0.35, r * 0.62], BLACK),
  ball([x + s * gap + look * r * 0.35 - r * 0.2, y + r * 0.75, z + r * 0.25], [r * 0.2, r * 0.15, r * 0.2], SHINE), ...(cross ? [rod([x + s * gap * 0.35, y + r * 0.5, z + r * 0.9], [x + s * gap * 1.8, y + r * 0.4, z + r * (0.9 + cross)], r * 0.28, r * 0.28, BLACK)] : [])]);
const feet = (t, gap, high, r, m, y = 0) => [-1, 1].map((s) => { const a = t * TAU + (s > 0 ? PI : 0); return [s, sin(a) * high * 0.8, Math.max(0, cos(a)) * high * 0.7]; }).flatMap(([s, y1, z1]) => [rod([s * gap, y, high + r], [s * gap, y + y1, z1 + r], r * 0.6, r * 0.6, m), ball([s * gap, y + y1 + r * 0.5, z1 + r * 0.7], [r * 1.05, r * 1.4, r * 0.8], m)]);
const star = (x, y, z, r, m) => range(5).flatMap((i) => { const a = (i / 5) * TAU + PI / 2; return [rod([x, y, z], [x + cos(a) * r, y, z + sin(a) * r], r * 0.42, r * 0.1, m)]; });

// ---- Toys. `look` is 0 (new), 1 and 2 (path 1), 3 and 4 (path 2). `f` is 0 at rest, 1 and 2 at work.

const pedestal = (look, f) => { const lv = look === 0 ? 0 : look % 2 ? 1 : 2; return lv === 0 ? [] : [cone([0, 0, 0.9], [16.5, 16, 0.9], lv === 2 ? BRASS : STEEL)]; };
const path = (look) => (look === 0 ? 0 : look < 3 ? 1 : 2), step = (look) => (look === 0 ? 0 : look % 2 ? 1 : 2);

function jar(look, f) {
  const p = path(look), s = step(look), r = p === 1 ? 11.5 + s : 10.5, h = p === 2 ? 11 + s * 2.4 : 9.6 + (p ? 1 : 0);
  const lid = p === 1 ? PURPLE : p === 2 ? RED : TEAL, glass = clear(p === 2 ? "#ffe7a0" : "#a6dcc8", f ? 0.62 : 0.42);
  const lights = p === 2 ? [[0, 0.1, 0]] : range(p === 1 ? 5 + s * 3 : 4).map((i) => [sin(i * 2.4 + f * 1.4) * 0.72, 0, cos(i * 1.7 + f) * 0.62]);
  return [...pedestal(look), cone([0, 0, h + 1], [r, r * 0.94, h], glass, { round: 1 }), cone([0, 0, h * 2 + 3], [r * 0.82, r * 0.82, 1.4], lid, { round: 0.5 }), cone([0, 0, h * 2 + 5], [r * 0.6, r * 0.5, 0.8], lid, { round: 0.4 }),
    ...lights.map(([a, , b]) => { const x = a * r * 0.8, y = Math.sqrt(Math.max(0, r * r - x * x)) + 0.4, k = p === 2 ? 4.4 + s * 1.2 + f * 0.8 : 1.9 + f * 0.5; return ball([x, y, h + 1 + b * h * 0.9], [k, 1.6, p === 2 ? k * 1.3 : k], glow(f ? "#fffbc0" : "#ffe75a")); }),
    ball([-r * 0.55, r * 0.9, h * 1.5], [1, 0.6, h * 0.36], SHINE), ...(s === 2 ? star(0, 3, h * 2 + 10, 4.6, BRASS) : [])];
}
function globe(look, f) {
  const p = path(look), s = step(look), r = 11.4 + (p === 1 ? s : s * 0.5), z = 8 + r * 0.86, base = p === 1 ? PURPLE : p === 2 ? BLUE : NAVY;
  return [...pedestal(look), cone([0, 0, 4], [12.5, 10, 4], base, { round: 0.8 }), cone([0, 0, 8], [10.4, 10.4, 0.6], BRASS), ball([0, 0, z], r, clear("#a9dcf7", 0.66)),
    ball([0, r * 0.72, z - r * 0.5], [r * 0.72, r * 0.3, r * 0.24], WHITE), cone([-2.4, r * 0.92, z - r * 0.1], [3, 0.3, 4], GREEN), box([3.6, r * 0.9, z - r * 0.3], [2, 1, 1.8], RED), 
    ...range(9 + s * 3).map((i) => { const a = i * 2.39 + f * 0.9, d = r * 0.78 * Math.sqrt(((i * 7) % 11) / 11), x = cos(a) * d, q = sin(a) * d; return ball([x, Math.sqrt(Math.max(0, r * r - x * x - q * q)) + 0.2, z + q], f ? 1.05 : 0.8, SHINE); }),
    ball([-r * 0.45, r * 0.7, z + r * 0.52], [2, 0.8, 2.6], SHINE), ...(p === 2 ? range(5 + s).map((i) => { const a = (i / (5 + s)) * TAU + 0.3; return cone([cos(a) * 13, sin(a) * 13, 4 + s * 1.5], [2.4, 0.2, 5 + s * 1.5], clear("#c9f2ff", 0.7), { turn: [a, 0.3, 0] }); }) : []),
    ...(p === 1 ? range(6).map((i) => { const a = (i / 6) * TAU; return ball([cos(a) * 12.4, sin(a) * 12.4, 6], 1.7 + s * 0.4, WHITE); }) : [])];
}
function sock(look, f) {
  const p = path(look), s = step(look), [a, b] = p === 1 ? ["#3aa7c9", "#f7efdc"] : p === 2 ? ["#e2473f", "#ffd23f"] : ["#e86a9a", "#f7efdc"], cloth = bands(a, b, 3.2), lean = f ? 1.4 : 0;
  const bolt = (x, y, z, k) => [rod([x, y, z], [x + 2 * k, y, z + 3.6 * k], 0.8 * k, 0.8 * k, glow("#fff27a")), rod([x + 2 * k, y, z + 3.6 * k], [x - 0.6 * k, y, z + 4.4 * k], 0.8 * k, 0.8 * k, glow("#fff27a")), rod([x - 0.6 * k, y, z + 4.4 * k], [x + 2 * k, y, z + 9 * k], 0.8 * k, 0.4 * k, glow("#ffffff"))];
  return [...pedestal(look), rod([-3, -2, 7], [-3 + lean, -2, 27 + s * 2], 7.6, 7, cloth), ball([-3, 1, 7], [8, 8, 7], cloth, { melt: 3 }), rod([-1, 3, 6.4], [8, 9, 5.4], 6.8, 5.8, cloth, { melt: 2 }), ball([10.5, 11, 5.4], [4.6, 4.6, 4.8], paint(p === 2 ? "#ffd23f" : "#f7efdc", 0.05)),
    cone([-3 + lean, -2, 29 + s * 2], [7.9, 7.9, 2.6], paint(b, 0.05), { round: 0.8 }), cone([-3 + lean, -2, 32 + s * 2], [5.6, 5.6, 0.3], BLACK), ...eyes(-3 + lean, 5.4, 21 + s, 3.4, 2.7),
    ...(f ? [...bolt(-5, 2, 33 + s * 2, 1.15 + s * 0.15), ...bolt(8, 4, 20, 0.9), ...bolt(-14, 3, 18, 0.9)] : [...bolt(-4, 0, 32 + s * 2, 0.7)]),
    ...(p === 1 ? [ball([-10, 9, 5 + s], 5 + s, bands("#3aa7c9", "#2a7f9c", 1.2, 0))] : []), ...(p === 2 ? star(8, 14, 13 + s, 3.4 + s, YELLOW) : [])];
}
function fan(look, f) {
  const p = path(look), s = step(look), r = 11.4 + (p === 1 ? s * 1.4 : 0), z = 14 + r * 0.72, m = p === 1 ? BLUE : p === 2 ? GREEN : TEAL, turn = f * 0.7 + 0.2, blade = p === 2 ? paint("#d8f5a8", 0.3) : p === 1 ? paint("#bfe0ff", 0.4) : CREAM;
  const at = (a, k, y = 0) => [cos(a) * k, y, z + sin(a) * k];
  return [...pedestal(look), cone([0, 0, 2], [11, 8, 2], m, { round: 0.8 }), rod([0, -2, 3], [0, -2, z], 2, 1.8, m), ball([0, -3, z], [4.4, 4.4, 4.4], m),
    ...range(28).map((i) => rod(at((i / 28) * TAU, r, 3), at(((i + 1) / 28) * TAU, r, 3), 1.15, 1.15, m)), ...range(p === 1 ? 4 : 3).map((i) => { const a = turn + (i / (p === 1 ? 4 : 3)) * TAU; return ball(at(a, r * 0.52, 3), [r * 0.44, 1.2, r * 0.25], blade, { turn: [0, -a - 0.35, 0] }); }),
    ball([0, 5, z], [2.7, 2, 2.7], BRASS), ...(p === 2 ? [[-1, 0.7], [1, -0.7]].map(([k, a]) => ball([k * 9, 9, 4.5], [5, 1.8, 2.6], GREEN, { turn: [0, a, 0] })) : []), ...(s === 2 ? star(0, 5, 4.4, 3.6, BRASS) : [])];
}
function music(look, f) {
  const p = path(look), s = step(look), m = p === 1 ? paint("#4a4fae", 0.4) : p === 2 ? paint("#d8952a", 0.6) : PINK, a = f * 2.1;
  const figure = p === 1 ? [...range(9).map((i) => { const b = -1.9 + (i / 8) * 3.8 + PI; return ball([cos(b) * 5.4 + 1.6, 1, 26 + s + sin(b) * 5.4], 2.4 - abs(i - 4) * 0.35, glow("#ffe98a")); })] : p === 2 ? [cone([0, 1, 25.5 + s], [6 + s * 0.6, 6 + s * 0.6, 1.4], BRASS, { turn: [0, 0, PI / 2] }), ...star(0, 3.2, 25.5 + s, 3.4, WHITE)]
    : [cone([0, 1, 20], [5.6, 1.2, 3.4], WHITE), rod([0, 1, 22], [0, 1, 27], 1.4, 1.2, WHITE), ball([0, 1, 29.4], 2.4, paint("#f0b98f", 0.1)), rod([0, 1, 25], [cos(a) * 6, 1 + sin(a) * 3, 29], 0.7, 0.6, WHITE), rod([0, 1, 25], [-cos(a) * 6, 1 - sin(a) * 3, 29], 0.7, 0.6, WHITE)];
  return [...pedestal(look), box([0, 0, 7], [12.6, 12, 6], m, { round: 1 }), box([0, 0, 13.2], [11.4, 11, 0.4], BRASS), box([0, 0, 13.8], [10, 9.6, 0.4], DARKWOOD), ...placed([box([0, 0, 6.4], [12.6, 1.2, 6.6], m, { round: 0.8 }), box([0, 1.1, 6.4], [9.6, 0.5, 4.4], clear("#ffe3ee", 0.6))], [0, -13, 13.6], [0, 0, 0.25]),
    cone([0, 1, 15.6], [3.4, 3, 2], BRASS), ...figure, box([0, 12.6, 7], [3, 0.6, 2.6], BRASS, { round: 0.5 }), rod([13, 0, 7], [17, 0, 7], 0.8, 0.8, STEEL), ball([17, cos(a) * 2, 7 + sin(a) * 3.4], 1.8, RED)];
}
function jack(look, f) {
  const p = path(look), s = step(look), m = p === 1 ? paint("#e8632c", 0.4) : p === 2 ? paint("#39427e", 0.4) : BLUE, up = [15, 27, 21][f] + s * 1.5;
  const coil = range(22).map((i) => { const a = (i / 22) * TAU * 3, q = 12 + (i / 22) * (up - 10); return [cos(a) * 4, sin(a) * 4, q]; });
  const head = p === 2 ? [ball([0, 1, up + 5], [8 + s, 7 + s, 7.4 + s], RED), ball([-6.4 - s, 3, up + 3], [3.2, 3, 4], RED), cone([0, 0, up - 2], [5, 5.6, 1.8], WHITE), ball([-2.6, 6, up + 8], [1.6, 0.8, 1.8], SHINE)]
    : [ball([0, 0, up + 5], [7 + s * 0.6, 6.6, 6.8 + s * 0.5], paint("#ffe0b8", 0.15)), ...eyes(0, 5.6, up + 6, 2.8, 2), ball([0, 7, up + 3.4], 1.7, RED), rod([-3, 6, up + 1], [3, 6, up + 1], 0.7, 0.7, BLACK), ...[-1, 1].flatMap((k) => [rod([k * 2, -1, up + 9], [k * 10, 0, up + 13], 4, 1.5, k > 0 ? RED : p === 1 ? YELLOW : GREEN), ball([k * 11, 0.4, up + 12.4], 2, BRASS)]), ...(p === 1 ? [cone([0, -1, up + 14], [4, 0.8, 4], PURPLE), ball([0, -1, up + 18], 2, BRASS)] : [])];
  return [...pedestal(look), box([0, 0, 6.6], [12.4, 12, 5.8], m, { round: 0.9 }), ...[-1, 1].flatMap((k) => [box([k * 11.6, 12, 6.6], [1, 0.6, 5.8], BRASS), box([0, 12.2, 6.6 + k * 5], [12, 0.5, 0.9], BRASS)]), ...star(0, 12.4, 6.6, 3.6, YELLOW), box([0, 0, 12.5], [10.6, 10.2, 0.4], BLACK),
    box([0, -13.6, 15], [12, 1, 7], m, { round: 0.6, turn: [0, 0, 0.35] }), ...coil.slice(1).map((c, i) => rod(coil[i], c, 1, 1, STEEL)), ...head];
}
export const TOYS = { jar, globe, sock, fan, box: music, jack };

// ---- Noises. `t` goes from 0 to 1 in one step pair, `s` is 1 for right and -1 for left.

const bob = (t) => abs(sin(t * TAU)) * 1.2;
const NOISES = {
  drip: (t, s) => { const z = 9.5 + bob(t), m = clear("#4db4ff", 0.62); return [...feet(t, 3.4, 2.4, 1.7, BLUE), ball([0, 0, z], [7.6, 7.2, 7], m, { melt: 3 }), cone([-s * 0.6, 0, z + 7.4], [5.2, 0.4, 4.6], m, { melt: 4 }), ball([-3.4, 5.4, z + 2.6], [1.3, 0.7, 1.9], SHINE), ...eyes(s * 1.4, 6, z, 2.7, 2.3, s), ball([s * 1.4, 7, z - 3.4], [1.3, 0.6, 0.9], BLACK)]; },
  tick: (t, s) => { const z = 10 + bob(t), y = 3; return [...[-1, 1].flatMap((k) => [0, 1].map((j) => { const a = t * TAU + j * PI + (k > 0 ? 1.4 : 0); return rod([k * 3.4 + (j - 0.5) * 3, 0, 6], [k * 6 + sin(a) * 3.4, 2, 0.8 + Math.max(0, cos(a)) * 2], 0.9, 0.9, BLACK); })),
      cone([0, 0, z], [7.8, 7.8, 2.8], ORANGE, { turn: [0, 0, PI / 2], round: 0.6 }), cone([0, y, z], [6.2, 6.2, 0.6], WHITE, { turn: [0, 0, PI / 2] }), rod([0, y + 1, z + 1.5], [s * 3.6, y + 1, z + 4.6], 0.6, 0.5, RED), ...eyes(s, y + 1, z - 0.4, 2.4, 1.9, s, 0.5), cone([0, 0, z + 9.6], [1.4, 1.4, 1.4], BRASS), ball([0, 0, z + 11.8], [2.8, 1.4, 1.3], BRASS), rod([-s * 9, 0, z + 2], [-s * 14, 0, z + 3], 0.5, 0.2, WHITE), rod([-s * 9, 0, z - 2], [-s * 13, 0, z - 2], 0.5, 0.2, WHITE)]; },
  bin: (t, s) => { const z = 11 + bob(t) * 0.5, up = 1.2 + bob(t) * 1.4; return [...feet(t, 4.4, 2, 2.1, IRON), cone([0, 0, z], [8.4, 10, 8], STEEL, { round: 0.6 }), ...range(9).map((i) => { const a = (i / 9) * TAU + 0.2; return rod([cos(a) * 8.8, sin(a) * 8.8, z - 7], [cos(a) * 10.4, sin(a) * 10.4, z + 6], 0.8, 0.8, IRON); }), cone([0, 0, z + 9], [10.4, 10.4, 0.7], BLACK),
      ...placed([cone([0, 0, 0], [11.8, 11, 1.2], STEEL, { round: 0.6 }), cone([0, 0, 2], [8, 3, 1.4], STEEL, { round: 0.6 }), rod([-3, 0, 4.4], [3, 0, 4.4], 1, 1, IRON)], [0, 0, z + 10 + up], [0, s * 0.12, 0]), ...eyes(s * 1.4, 10.2, z + 2.6, 3.4, 2.8, s, 0.45)]; },
  chirp: (t, s) => { const z = 34, w = sin(t * TAU); return [ball([0, 0, z], [8, 7.4, 7.4], YELLOW), ball([0, 3, z - 2.4], [5.6, 5, 4.6], CREAM), ...[-1, 1].map((k) => ball([k * 9.4, -1, z + 1 + w * 4], [6.4, 3.6, 1.7], ORANGE, { turn: [0, -k * w * 0.75, 0] })), rod([-s * 5, -4, z], [-s * 12, -6, z + 4], 2.4, 1.6, ORANGE), cone([s * 3, 8.6, z - 0.4], [2.2, 0.2, 2.2], ORANGE, { turn: [0, 0, -PI / 2] }), ...eyes(s * 2.4, 6.4, z + 2.6, 3, 2.3, s), ...[-1, 0, 1].map((k) => rod([k, 0, z + 7], [k * 2.4 - s, 0, z + 11], 0.9, 0.5, RED))]; },
  ringer: (t, s) => { const z = 4.4 + bob(t), k = sin(t * TAU) * 0.16; return [...feet(t, 4.4, 2.2, 1.9, PURPLE), ...placed([cone([0, 0, 8], [10.6, 5.6, 6.6], BRASS, { round: 1 }), ball([0, 0, 15], [6, 6, 4.4], BRASS), cone([0, 0, 1.6], [11.8, 11.4, 1.2], BRASS, { round: 0.5 }), cone([0, 0, 13.4], [6.9, 6.6, 0.9], RED), rod([0, 0, 18], [0, 0, 22], 1.6, 1.3, DARKWOOD), ball([0, 0, 23], 2.3, DARKWOOD), ...eyes(s * 1.3, 8, 8.4, 3.2, 2.6, s), ball([s * 1.3, 10.4, 4], [2, 0.8, 1.6], BLACK)], [0, 0, z], [0, k, 0])]; },
  ding: (t, s) => { const z = 2.4 + bob(t); return [...feet(t, 2.6, 1.2, 1.2, RED), cone([0, 0, z + 4.4], [6.2, 3.4, 3.6], BRASS, { round: 0.8 }), ball([0, 0, z + 8.4], [3.6, 3.6, 2.6], BRASS), ball([0, 0, z + 11.4], 1.4, RED), ...eyes(s * 0.8, 5, z + 5, 2, 1.7, s)]; },
  mug: (t, s) => { const z = 10.6 + bob(t) * 0.7; return [...feet(t, 3.8, 2, 1.9, DARKWOOD), cone([0, 0, z], [7.8, 9, 7.4], WHITE, { round: 0.8 }), cone([0, 0, z + 2], [9, 9.2, 1.5], GREEN), cone([0, 0, z + 8], [7.8, 7.8, 0.3], paint("#6b3d1e", 0.6)), ...range(9).map((i) => { const a = -1.4 + (i / 8) * 2.8, b = -1.4 + ((i + 1) / 8) * 2.8; return rod([-s * (8 + cos(a) * 5), 0, z + sin(a) * 4.6], [-s * (8 + cos(b) * 5), 0, z + sin(b) * 4.6], 1.4, 1.4, WHITE); }), ...eyes(s * 1.4, 8.2, z - 0.6, 3, 2.4, s), rod([s * 1.4 - 2, 8.6, z - 4.4], [s * 1.4 + 2, 8.6, z - 4.4], 0.6, 0.6, RED),
      ...[-1, 0, 1].flatMap((k) => range(4).map((i) => ball([k * 4 + sin(i * 1.2 + t * TAU + k) * 1.5, 0, z + 11 + i * 2.8], 1.5 - i * 0.22, glow("#e9fff0", 0.9))))]; },
  rooster: (t, s) => { const z = 20 + bob(t) * 1.4, S = s; return placed([...feet(t, 6, 6, 2.2, ORANGE), ball([0, 0, z], [15, 13, 13], WHITE, { melt: 5 }), ball([S * 9, 3, z + 12], [8.4, 8, 10], WHITE, { melt: 6 }), ...range(5).map((i) => { const a = 0.5 + i * 0.34; return rod([-S * 8, -4, z + 4], [-S * (8 + cos(a) * 19), -7, z + 6 + sin(a) * 19], 3.6, 2.4, [RED, BLUE, GREEN, PURPLE, ORANGE][i]); }),
      ...range(4).map((i) => ball([S * (4 + i * 3.4), 3, z + 22 - abs(i - 1.4) * 1.6], [2.8, 1.8, 4], RED)), cone([S * 17, 7, z + 12], [3.6, 0.3, 4.4], ORANGE, { turn: [0, S * PI / 2, 0] }), ball([S * 14, 8, z + 6], [2, 1.8, 3.4], RED), ...eyes(S * 10, 10, z + 14, 3.6, 3.1, S, 0.6), ball([-S * 3, 11, z], [8, 3.6, 6], CREAM, { turn: [0, sin(t * TAU) * 0.3, 0] })], [0, 0, 0], 0, 0.92); },
  vacuum: (t, s) => { const z = 17, j = sin(t * TAU * 2) * 0.6, S = s; return [...[-1, 1].flatMap((k) => [cone([k * 11, 9, 4.6], [4.6, 4.6, 1.8], BLACK, { turn: [0, 0, PI / 2] }), cone([k * 11, 11, 4.6], [2, 2, 0.6], STEEL, { turn: [0, 0, PI / 2] })]), ball([0, 0, z + j], [18, 14, 13.4], PURPLE), box([0, 0, 7], [15, 12, 2.6], IRON, { round: 1.4 }), ball([-S * 4, -1, z + 8 + j], [10, 9, 7], paint("#b27ce8", 0.6)), rod([-7, -1, z + 16 + j], [7, -1, z + 16 + j], 1.5, 1.5, IRON),
      ...range(12).map((i) => { const a = i / 11; return rod([S * (12 + a * 9), 6 + a * 3, z + 7 + sin(a * PI) * 9 - a * 15], [S * (12 + (a + 0.09) * 9), 6 + a * 3, z + 7 + sin(Math.min(1, a + 0.09) * PI) * 9 - (a + 0.09) * 15], i % 2 ? 2.8 : 3.4, i % 2 ? 2.8 : 3.4, IRON); }), box([S * 21, 9, 5], [6, 4, 3.4], RED, { round: 1 }), box([S * 21, 13, 3.6], [5, 0.6, 1.4], BLACK), ...eyes(0, 12.4, z + 3 + j, 5, 4.2, S, 0.6), ...range(5).map((i) => box([(i - 2) * 3, 13.4 - abs(i - 2) * 0.4, z - 5 + j], [1, 0.8, 1.7], WHITE))]; },
  alarm: (t, s) => { const z = 25 + bob(t), k = sin(t * TAU) * 0.1; return placed([...feet(t, 9, 5, 3, IRON), ...placed([cone([0, 0, 0], [19, 19, 6.4], RED, { turn: [0, 0, PI / 2], round: 1.4 }), cone([0, 7.6, 0], [15.6, 15.6, 0.7], WHITE, { turn: [0, 0, PI / 2] }), ...range(12).map((i) => { const a = (i / 12) * TAU; return ball([cos(a) * 13.4, 8.4, sin(a) * 13.4], i % 3 ? 0.8 : 1.4, BLACK); }), ...eyes(0, 8.6, 3.4, 5, 4, s, 0.7), rod([-6, 9, -6], [0, 9, -8], 1.2, 1.2, BLACK), rod([0, 9, -8], [6, 9, -5], 1.2, 1.2, BLACK), ball([0, 9.4, -7.4], [4.4, 0.8, 2.6], BLACK), ball([0, 9.8, -8], [2.8, 0.7, 1.2], RED),
      ...[-1, 1].flatMap((q) => [ball([q * 12, 0, 20 + (q * sin(t * TAU * 2)) * 0.9], [8.4, 8.4, 6.4], BRASS), rod([q * 10, 0, 14], [q * 12, 0, 20], 1.4, 1.4, IRON), ball([q * 14, 0, 27], 1.6, BRASS)]), rod([0, 0, 18], [sin(t * TAU * 2) * 3, 0, 27], 1.2, 1.2, IRON), ball([sin(t * TAU * 2) * 3, 0, 28], 2.8, IRON)], [0, 0, z], [0, k, 0])], [0, 0, 0], 0, 0.98); },
};
export { NOISES };

// ---- On the bed

// The sleeper, seen from the foot of the bed. 0 and 1 breathe, 2 stirs, 3 is awake.
export function sleeper(f) {
  const skin = paint("#f2b98d", 0.1), hair = paint("#6e3b22", 0.1), cap = bands("#3f63c4", "#f4ecd8", 4.2, 0), rise = f === 1 ? 0.8 : 0, z = 12;
  const lids = f < 2 ? [-1, 1].flatMap((k) => range(5).map((i) => rod([k * 6 + (i - 2.5) * 1.4, 14.6, z + 1.5 - sin((i / 5) * PI) * 1.5], [k * 6 + (i - 1.5) * 1.4, 14.6, z + 1.5 - sin(((i + 1) / 5) * PI) * 1.5], 0.6, 0.6, BLACK)))
    : f === 2 ? [...eyes(6, 13.4, z + 2, 0.01, 3), rod([-8.4, 14.6, z + 1.4], [-3.6, 14.6, z + 1.2], 0.7, 0.7, BLACK)] : eyes(0, 13.6, z + 2.4, 5.6, 4);
  return [ball([0, 0, z], [16, 15, 13.4 + rise * 0.4], skin), ...[-1, 1].map((k) => ball([k * 15.4, 1, z], [3, 3, 4], skin)), ...range(7).map((i) => ball([(i - 3) * 4, 9 - abs(i - 3) * 1.2, z + 9.4 - abs(i - 3) * 0.7], [3.6, 3.4, 3], hair)), ...lids,
    ball([0, 15.4, z - 2.4], [1.9, 1.6, 1.6], paint("#eda277", 0.1)), ...(f === 3 ? [ball([0, 13.8, z - 7], [2.8, 1, 2.6], BLACK)] : [ball([0, 13.8, z - 6.6], [1.4 + rise, 0.8, 1 + rise], BLACK)]), ...[-1, 1].map((k) => ball([k * 9, 11.4, z - 3.4], [2.8, 1, 1.8], paint("#f28f7c", 0))),
    ball([0, -3, z + 9], [15, 13, 8], cap), rod([4, -6, z + 14], [22, -4, z + 13 + rise], 8, 3.6, cap, { melt: 3 }), rod([22, -4, z + 13 + rise], [31, 3, z + 3], 3.8, 2.2, cap), ball([32, 5, z - 1], 4, WHITE)];
}
export function cat(f) {
  const fur = (out, p, n, w) => { const c = hex(sin(w[0] * 0.34 + sin(w[1] * 0.14) * 1.6) > 0.55 ? "#c9632a" : "#f0963f"); for (let i = 0; i < 3; i++) out[i] = c[i]; return 0.03; }, r = [0, 0.8, 1.3, 0.8][f], white = paint("#fff3df", 0.05);
  return [ball([2, -6, 9], [28, 27, 15 + r], fur, { melt: 6 }), ball([-17, 18, 9], [12.4, 11, 10], fur, { melt: 3 }), ...[-1, 1].map((k) => cone([-17 + k * 7.4, 16, 20], [4.4, 0.5, 4.4], fur)), ...[-1, 1].map((k) => cone([-17 + k * 7.4, 18, 19.4], [2.4, 0.3, 3], PINK)),
    ...[-1, 1].flatMap((k) => range(4).map((i) => rod([-17 + k * 5 + (i - 2) * 1.5, 28.4, 10.4 - sin((i / 4) * PI) * 1.4], [-17 + k * 5 + (i - 1) * 1.5, 28.4, 10.4 - sin(((i + 1) / 4) * PI) * 1.4], 0.55, 0.55, BLACK))), ball([-17, 28.6, 7.6], [3.6, 2, 2.6], white), ball([-17, 30.4, 9], [1.3, 0.8, 0.9], PINK),
    ...range(14).map((i) => { const a = -0.5 + (i / 14) * 2.6, b = -0.5 + ((i + 1) / 14) * 2.6; return rod([2 + cos(a) * 27, -2 + sin(a) * 27, 4.6], [2 + cos(b) * 27, -2 + sin(b) * 27, 4.6], 4.6, 4.6, i > 11 ? white : fur); })];
}
export function teddy(f) {
  const fur = paint("#b9824a", 0, 0.35), pale = paint("#e6c08a", 0, 0.3), k = f ? 0.22 : 0;
  return placed([ball([0, 0, 9], [9.4, 8, 9], fur), ball([0, 5, 9], [6, 4, 6], pale), ball([0, 1, 22], [9, 8, 8], fur), ...[-1, 1].flatMap((s) => [ball([s * 7.4, 0, 29], [3.4, 2.4, 3.4], fur), ball([s * 7.4, 1.6, 29], [2, 1.4, 2], pale), ball([s * 7, 9, 3.4], [4, 5.4, 4], fur), ball([s * 7, 13.4, 3.6], [2.4, 1.2, 2.4], pale), ball([s * 10, 3, 12 + f * 2], [3.4, 3.4, 5.4], fur)]), ball([0, 8, 20], [4.4, 3, 3.4], pale), ball([0, 10.8, 21.4], [1.7, 1, 1.2], BLACK), ...[-1, 1].map((s) => ball([s * 3.6, 8, 24.4], [1.2, 0.8, 1.4], BLACK)), rod([-6, 6, 15], [6, 6, 15], 1.6, 1.6, RED), ball([0, 8, 15], 2.2, RED)], [0, 0, 0], [0, k, 0]);
}
export const bouncer = () => [ball([0, 0, 6], [6, 6, 6], bands("#e2473f", "#ffd23f", 2.6)), ball([-2, 3.6, 9], [1.3, 0.8, 1.3], SHINE)];

// ---- The title, sewn from thick yarn

const LETTERS = {
  F: [[0, 0, 0, 10], [0, 10, 6, 10], [0, 5.4, 4.6, 5.4]], I: [[1, 0, 1, 10]], V: [[0, 10, 3.4, 0], [3.4, 0, 6.8, 10]], E: [[0, 0, 0, 10], [0, 10, 5.6, 10], [0, 5.2, 4.6, 5.2], [0, 0, 5.6, 0]],
  M: [[0, 0, 0, 10], [0, 10, 3.8, 4], [3.8, 4, 7.6, 10], [7.6, 10, 7.6, 0]], O: "round", R: [[0, 0, 0, 10], [0, 10, 3.6, 10], [3.6, 10, 5.6, 8.6], [5.6, 8.6, 5.6, 6.6], [5.6, 6.6, 3.6, 5], [3.6, 5, 0, 5], [2.6, 5, 6, 0]],
  N: [[0, 0, 0, 10], [0, 10, 6.4, 0], [6.4, 0, 6.4, 10]], U: [[0, 10, 0, 3], [0, 3, 1.4, 0.6], [1.4, 0.6, 3.2, 0], [3.2, 0, 5, 0.6], [5, 0.6, 6.4, 3], [6.4, 3, 6.4, 10]], T: [[0, 10, 7, 10], [3.5, 10, 3.5, 0]],
  S: [[5.6, 8.8, 3.8, 10], [3.8, 10, 1.6, 9.8], [1.6, 9.8, 0.2, 8.2], [0.2, 8.2, 0.8, 6.2], [0.8, 6.2, 5, 4.2], [5, 4.2, 5.8, 2.2], [5.8, 2.2, 4.4, 0.4], [4.4, 0.4, 2, 0], [2, 0, 0, 1.4]],
};
const WIDE = { F: 6, I: 2, V: 6.8, E: 5.6, M: 7.6, O: 7.4, R: 6, N: 6.4, U: 6.4, T: 7, S: 5.8 };
LETTERS.O = range(14).map((i) => { const a = (i / 14) * TAU, b = ((i + 1) / 14) * TAU; return [3.7 + cos(a) * 3.7, 5 + sin(a) * 5, 3.7 + cos(b) * 3.7, 5 + sin(b) * 5]; });
export function words(text, size, colors, thick) {
  const out = [];
  let x = 0;
  const wide = [...text].reduce((sum, c) => sum + (c === " " ? 4 : WIDE[c] + 3.4), -3.4);
  [...text].forEach((c, n) => {
    if (c === " ") { x += 4; return; }
    const m = bands(colors[n % colors.length][0], colors[n % colors.length][1], 1.7);
    for (const [a, b, p, q] of LETTERS[c]) out.push(rod([(x + a - wide / 2) * size, 0, b * size + thick + sin(n * 1.9) * size * 0.5], [(x + p - wide / 2) * size, 0, q * size + thick + sin(n * 1.9) * size * 0.5], thick, thick, m));
    x += WIDE[c] + 3.4;
  });
  return out;
}
