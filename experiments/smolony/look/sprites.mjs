// The list of all pictures: their size, frames and how to draw each. make.mjs draws and packs them.
import * as G from "./ground.mjs";
import * as E from "./effects.mjs";
import * as I from "./icons.mjs";
import * as T from "./models.mjs";
import * as P from "./people.mjs";
import { DOWN, placed, render, space, UP } from "./render.mjs";

const DRAFT = process.env.DRAFT ? { samples: 2, rays: 2 } : {};
export const sprites = [];
let group = "people";
const add = (name, width, height, frames, draw, more = {}) => sprites.push({ name, width, height, frames, draw, group, density: 4, ...more });
// `anchor` is where the middle of the thing touches the ground. Empty edges are cut off later.
const solid = (name, width, height, anchor, frames, model, more = {}) => {
  const { density = 5, columns, rows, plan, foot, lift, ...options } = more;
  // Room for long shadows and for what sticks out.
  width += 24; height += 14; anchor = [anchor[0] + 8, anchor[1] + 8];
  add(name, width, height, frames, (i) => render(model(i), { width, height, anchor, density, ...options, ...DRAFT }), { columns, rows, anchor, density, plan, foot, lift });
};

const SIZE = 1.12; // people are a little larger than true, so that they stand out
// One row for each direction, clockwise on the screen from the right. Each row is cut to its own size.
const facing = (shapes, way) => { const a = (way * Math.PI) / 4; return placed(shapes, [0, 0], Math.atan2(Math.sin(a) / DOWN, Math.cos(a)), SIZE); };
const people = (name, w, h, anchor, poses, model, density = 4) =>
  solid(name, w, h, anchor, 8 * poses, (i) => facing(model(i % poses), Math.floor(i / poses)), { columns: poses, rows: true, density });
people("settler_walk", 29, 25, [10, 18], P.WALK + 1, P.settler.walk);
people("settler_chop", 44, 40, [18, 24], P.CHOP, P.settler.chop);
people("settler_mine", 44, 40, [18, 24], P.MINE, P.settler.mine);
people("settler_build", 34, 32, [13, 20], P.BUILD, P.settler.build);
people("settler_forage", 34, 32, [13, 20], P.FORAGE, P.settler.forage);
people("settler_farm", 38, 34, [15, 21], P.FARM, P.settler.farm);
people("settler_fall", 60, 50, [26, 28], P.FALL, P.settler.fall);
people("musketeer_walk", 34, 30, [12, 21], P.WALK + 1, P.musketeer.walk);
people("musketeer_fire", 48, 40, [20, 25], P.FIRE, P.musketeer.fire);
people("musketeer_fall", 60, 50, [26, 28], P.FALL, P.musketeer.fall);
people("pikeman_walk", 48, 40, [17, 29], P.WALK + 1, P.pikeman.walk);
people("pikeman_stab", 68, 58, [30, 33], P.STAB, P.pikeman.stab);
people("pikeman_fall", 72, 60, [32, 34], P.FALL, P.pikeman.fall);
people("ranger_walk", 36, 34, [14, 23], P.WALK + 1, P.ranger.walk);
people("ranger_fire", 54, 44, [23, 28], P.FIRE, P.ranger.fire);
people("ranger_fall", 62, 52, [27, 29], P.FALL, P.ranger.fall);
people("cavalry_walk", 56, 48, [20, 32], P.WALK + 1, P.cavalry.walk);
people("cavalry_strike", 60, 52, [22, 35], P.STRIKE, P.cavalry.strike);
people("cavalry_fall", 72, 58, [32, 36], P.FALL, P.cavalry.fall);
people("gun_walk", 66, 58, [30, 34], P.WALK + 1, P.gun.walk, 3.4);
people("gun_fire", 72, 62, [32, 36], P.SHOOT, P.gun.fire, 3.4);
people("gun_fall", 80, 68, [38, 38], P.FALL, P.gun.fall, 3); // large, so a little coarser, to save memory

// ---- Buildings: started, half built, done, damaged, and what is left

group = "buildings";
const building = (name, w, h, anchor, make, frames = [0, 1, 2, 3, 4]) => {
  let plan; // made once in each thread
  solid(name, w, h, anchor, frames.length, (i) => (plan ??= make()).frames(frames[i]), { columns: 3, plan: () => (plan ??= make()) });
};
building("town", 128, 118, [48, 81], T.town, [2, 3, 4]);
building("province", 128, 126, [48, 89], T.province, [2, 3, 4]);
building("house", 72, 62, [28, 40], T.house);
building("barracks", 80, 72, [34, 49], T.barracks);
building("farm", 110, 86, [44, 58], T.farm);
building("foundry", 88, 78, [36, 48], T.foundry);
building("blockhouse", 74, 74, [30, 50], T.blockhouse);
building("cabin", 72, 62, [28, 40], T.cabin, [2]);
solid("sails", 56, 56, [28, 28 + 30 * UP], T.SAILS, T.sails, { lift: 30 * UP, shadow: 0, density: 4, columns: 5 });
solid("flag", 40, 26, [2, 24], T.FLAGS, (k) => T.flag(k, 28), { columns: 4 });

// ---- Trees, rocks and what grows

group = "land";
const node = (name, w, h, anchor, frames, model, more) => solid(name, w, h, anchor, frames, model, { foot: (i) => model(i), ...more });
node("woods", 76, 66, [25, 46], 4, T.grove, { density: 4, columns: 2 });
node("berries", 40, 34, [15, 18], 2, T.berries);
node("gold", 42, 34, [16, 18], 1, T.ore);
for (const c of [2, 3, 4]) for (const r of [2, 3, 4, 5]) node(`rocks${c}x${r}`, c * 10 + 26, r * 10 + 18, [c * 5 + 8, r * 5 + 8], 1, () => T.boulders(c, r), { density: 4 });
T.LEAVES.forEach((colors, i) => solid(`oak${i + 1}`, 60, 54, [21, 41], 1, () => T.oak(i + 1, colors), { density: 4 }));
[1, 2].forEach((i) => solid(`pine${i}`, 62, 52, [15, 42], 1, () => T.pine(i, i === 1 ? 50 : 40), { density: 4 }));
solid("birch", 52, 42, [11, 34], 1, () => T.birch(3), { density: 4 });
solid("bush", 26, 18, [10, 12], 1, () => T.bush(1));
solid("stump", 14, 9, [5, 6], 1, T.stump);
solid("tuft", 11, 8, [5, 6], 6, T.tuft, { shadow: 0.35 });
solid("reeds", 18, 17, [6, 13], 2, T.reeds, { shadow: 0.35 });
solid("pebbles", 13, 8, [5, 4], 2, T.pebbles);

// ---- Flat pictures of the land, and effects

const flat = (name, w, h, frames, draw, more) => add(name, w, h, frames, draw, { density: 4, ...more });
flat("grass", G.TILE, G.TILE, 1, () => G.grass(4), { tile: [G.TILE, G.TILE] });
flat("dirt", 42, 30, 6, (i) => G.dirt(42, 30, 11 + i * 5, 4), { columns: 3 });
flat("cobble", 130, 84, 1, () => G.cobble(130, 84, 4));
flat("meadow", 130, 90, 4, (i) => G.meadow(130, 90, i, 3), { columns: 2, density: 3 });
for (const layer of G.RIVER) { const d = layer === "deep" ? 1.5 : 2.5; flat(layer, 104, 72, 3, (i) => G.river(layer, 104, 72, i, d), { density: d }); }
flat("ripple", 30, 9, 16, (i) => G.ripple(Math.floor(i / 8), i % 8, 8, 4), { columns: 8 });
flat("smoke", 20, 20, 12, (i) => E.puff(i, 12, "chimney", 3), { columns: 6, density: 3 });
flat("blacksmoke", 20, 20, 12, (i) => E.puff(i, 12, "fire", 3), { columns: 6, density: 3 });
flat("gunsmoke", 20, 20, 9, (i) => E.puff(i, 9, "gun", 3), { density: 3 });
flat("fire", 16, 22, E.FIRE, (i) => E.fire(i, 4), {});
flat("flash", 20, 20, 16, (i) => E.flash(i, 3), { columns: 8, density: 3 });
solid("ball", 6, 6, [3, 4], 1, I.BALL, { shadow: 0 });

// ---- Things that make a settlement look lived in. The rules do not need them.

group = "decor";
solid("well", 28, 24, [9, 17], 1, T.well);
solid("stall", 36, 28, [13, 18], 1, T.stall);
solid("cannon", 34, 18, [15, 11], 1, T.cannon);
solid("cart", 42, 30, [16, 17], 1, T.cart);
solid("logpile", 32, 22, [12, 14], 1, T.pile);
solid("fence", 30, 11, [11, 8], 1, T.fence);
solid("fenceside", 12, 21, [3, 13], 1, T.fenceSide);
solid("garden", 36, 26, [17, 14], 1, T.garden);
solid("palisade", 72, 40, [29, 26], 1, () => T.palisade(26, 0.45));
solid("jetty", 26, 48, [9, 27], 1, T.jetty, { shadow: 0.4 });
solid("boat", 38, 22, [17, 13], 1, T.boat, { shadow: 0.4 });

// ---- Buttons and icons. Icons are 20 by 24 units, goods and the shield 16 by 16, the ship 32 by 24.

group = "screen";
const icon = (name, w, h, down, model) => add(name, w, h, 1, () => render(model(), { width: w, height: h, anchor: [w / 2, down], density: 5, shadow: 0, ...DRAFT }), { density: 5 });
for (const [name, [model, down]] of Object.entries(I.ICONS)) icon(`icon_${name}`, 20, 24, down, model);
icon("icon_ship", 32, 24, 20, I.SHIP);
for (const [name, model] of Object.entries(I.GOODS)) icon(`good_${name}`, 16, 16, { people: 19 }[name] ?? 11, model);
icon("cover", 16, 16, 14, I.COVER);
flat("ring", 24, 17, 2, (i) => E.ring(i, 4));
flat("plot", 10, 10, 2, (i) => E.plot(i, 4), { tile: [10, 10] });
flat("board", 64, 16, 1, () => E.board(4), { tile: [64, 16] });
flat("button", 60, 36, 3, (i) => E.button(60, 36, i, 4));
flat("wide", 124, 36, 3, (i) => E.button(124, 36, i, 4), { columns: 1 });
flat("scroll", 420, 200, 1, () => E.paper(420, 200, 2), { density: 2 });

// ---- For the game: which part of the screen a thing stands on, and places on a building, in
// units from its anchor.

export function foot(sprite) {
  const shapes = sprite.plan ? sprite.plan().frames(2) : sprite.foot(0), world = space(shapes);
  let box = [1e9, 1e9, -1e9, -1e9];
  for (let y = Math.floor(world.low[1]); y <= world.high[1]; y++) for (let x = Math.floor(world.low[0]); x <= world.high[0]; x++)
    if (world.at(x, y, 1) < 0) box = [Math.min(box[0], x), Math.min(box[1], y * DOWN), Math.max(box[2], x), Math.max(box[3], y * DOWN)];
  return box;
}
export function marks({ plan }) {
  const { marks, turn } = plan(), c = Math.cos(turn), s = Math.sin(turn);
  return Object.entries(marks).map(([name, list]) => [name, list.map(([x, y, z]) => [x * c - y * s, (x * s + y * c) * DOWN - z * UP])]);
}
