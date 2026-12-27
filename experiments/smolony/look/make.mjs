// Renders all pictures of the sample scene into art.png, and lists them in game.json.
// No picture comes from anywhere else.
//
//     node experiments/smolony/look/make.mjs
//     node experiments/smolony/look/make.mjs town,oak1 look.png    # only these, on green
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { deflateSync } from "node:zlib";
import * as G from "./ground.mjs";
import * as T from "./models.mjs";
import { DOWN, placed, render, UP } from "./render.mjs";

const DENSITY = 5; // image pixels for each unit of the world
const THREADS = Number(process.env.THREADS ?? 6);
const DRAFT = process.env.DRAFT ? { samples: 2, rays: 2 } : {};
const TEAMS = ["blue", "red"];
const WIDTH = 4096;

// ---- The list of sprites: size in units, and a function that draws each frame

const sprites = [];
const add = (name, width, height, frames, draw, more = {}) => sprites.push({ name, width, height, frames, draw, ...more });
// `anchor` is where the middle of the thing touches the ground. Empty edges are cut off
// later, and art.lua tells the game the size and anchor that are left.
const solid = (name, width, height, anchor, frames, model, more = {}) => {
  const { teams = [0], density = DENSITY, columns, ...options } = more;
  // Room for long shadows and for what sticks out.
  width += 24; height += 14; anchor = [anchor[0] + 8, anchor[1] + 8];
  add(name, width, height, frames, (i) => render(model(i), { width, height, anchor, density, teams, ...options, ...(options.fades ? { fade: options.fades(i) } : {}), ...DRAFT }), { teams, columns, anchor, density });
};

const SIZE = 1.12; // people are a little larger than true, so that they stand out
// People: one row for each direction, clockwise on the screen from the right.
const facing = (shapes, way) => { const a = (way * Math.PI) / 4; return placed(shapes, [0, 0], Math.atan2(Math.sin(a) / DOWN, Math.cos(a)), SIZE); };
const people = (name, w, h, anchor, ways, poses, model, more) =>
  solid(name, w, h, anchor, ways.length * poses, (i) => facing(model(i % poses), ways[Math.floor(i / poses)]), { columns: poses, ...more });
const ALL = [0, 1, 2, 3, 4, 5, 6, 7], SIDES = [0, 4];
people("settler_walk", 29, 25, [10, 18], ALL, T.WALK + 1, T.settler.walk);
people("woman_walk", 29, 25, [10, 18], ALL, T.WALK + 1, T.woman.walk);
people("settler_chop", 34, 29, [12, 21], SIDES, T.CHOP, T.settler.chop);
people("musketeer_walk", 30, 27, [10, 20], ALL, T.WALK + 1, T.musketeer.walk, { teams: [0, 1] });
people("musketeer_fire", 44, 29, [17, 21], SIDES, T.FIRE, T.musketeer.fire, { teams: [0, 1] });
people("musketeer_fall", 50, 32, [22, 21], SIDES, T.FALL, T.musketeer.fall, { teams: [0, 1], fades: (i) => T.musketeer.fade(i % T.FALL) });

solid("town", 128, 118, [48, 81], 1, T.town);
solid("house", 72, 62, [28, 40], 1, T.house);
solid("cabin", 68, 58, [26, 37], 1, T.cabin);
solid("blockhouse", 80, 72, [31, 49], 1, T.blockhouse);
solid("mill", 66, 64, [21, 46], 1, T.mill);
solid("sails", 56, 56, [28, 28 + 30 * UP], T.SAILS, T.sails, { shadow: 0, density: 4, columns: 5 });
solid("palisade", 72, 40, [29, 26], 1, () => T.palisade(26, 0.45));
solid("flag", 40, 26, [2, 24], T.FLAGS, (k) => T.flag(k, 28), { columns: 4 });

solid("well", 28, 24, [9, 17], 1, T.well);
solid("stall", 36, 28, [13, 18], 1, T.stall);
solid("cannon", 34, 18, [15, 11], 1, T.cannon);
solid("cart", 42, 30, [16, 17], 1, T.cart);
solid("logpile", 32, 22, [12, 14], 1, T.pile);
solid("stump", 14, 9, [5, 6], 1, T.stump);
solid("fence", 30, 11, [11, 8], 1, T.fence);
solid("fenceside", 12, 21, [3, 13], 1, T.fenceSide);
solid("field", 78, 48, [35, 26], 1, T.field);
solid("garden", 36, 26, [17, 14], 1, T.garden);
solid("jetty", 26, 48, [9, 27], 1, T.jetty, { shadow: 0.4 });
solid("boat", 38, 22, [17, 13], 1, T.boat, { shadow: 0.4 });

const LEAVES = [["#446b29", "#a3b84e"], ["#54792e", "#b4bd55"], ["#a85a24", "#e8a83e"]];
LEAVES.forEach((colors, i) => solid(`oak${i + 1}`, 60, 50, [19, 38], 1, () => T.oak(i + 1, colors)));
[1, 2].forEach((i) => solid(`pine${i}`, 62, 52, [15, 42], 1, () => T.pine(i, i === 1 ? 50 : 40)));
solid("birch", 52, 42, [11, 34], 1, () => T.birch(3));
solid("bush", 24, 17, [9, 11], 1, () => T.bush(1));
solid("berries", 24, 17, [9, 11], 1, () => T.bush(2, "#c62548"));
[[1, 4, 6.5], [2, 3, 4.5], [3, 5, 9]].forEach(([i, n, size]) => solid(`rocks${i}`, size * 5.2, size * 3.2, [size * 2.1, size * 2], 1, () => T.rocks(i, n, size, 0.7)));
solid("gold", 34, 21, [13, 13], 1, T.gold);
solid("tuft", 11, 8, [5, 6], 6, T.tuft, { shadow: 0.35 });
solid("reeds", 18, 17, [6, 13], 2, T.reeds, { shadow: 0.35 });
solid("pebbles", 13, 8, [5, 4], 2, T.pebbles);

const flat = (name, w, h, frames, draw, more) => add(name, w, h, frames, (i) => [draw(i)], { teams: [0], ...more });
flat("grass", G.TILE, G.TILE, 1, () => G.grass(4), { tile: [G.TILE, G.TILE] });
flat("dirt", 42, 30, 6, (i) => G.dirt(42, 30, 11 + i * 5, 4), { columns: 3 });
flat("cobble", 130, 84, 1, () => G.cobble(130, 84, 5));
flat("meadow", 130, 90, 4, (i) => G.meadow(130, 90, i, 4), { columns: 2 });
for (const layer of G.RIVER) flat(layer, 104, 72, 3, (i) => G.river(layer, 104, 72, i, layer === "deep" ? 1.5 : 3));
flat("ripple", 30, 9, 16, (i) => G.ripple(Math.floor(i / 8), i % 8, 8, 4), { columns: 8 });
flat("smoke", 20, 20, 12, (i) => G.puff(i, 12, false, 3), { columns: 6 });
flat("gunsmoke", 20, 20, 9, (i) => G.puff(i, 9, true, 3));
flat("flash", 14, 10, 4, (i) => G.flash(i, 4));

// ---- Drawing, in several threads

const jobs = sprites.flatMap((s, sprite) => Array.from({ length: s.frames }, (_, frame) => ({ sprite, frame })));

if (!isMainThread) {
  parentPort.on("message", (job) => parentPort.postMessage({ job, pictures: sprites[jobs[job].sprite].draw(jobs[job].frame) }));
} else {
  const start = Date.now(), only = process.argv[2]?.split(",");
  const wanted = jobs.map((_, i) => i).filter((i) => !only || only.includes(sprites[jobs[i].sprite].name));
  const drawn = new Map(), threads = Math.min(THREADS, wanted.length);
  // The largest first, so that no thread is left with one at the end.
  wanted.sort((a, b) => sprites[jobs[b].sprite].width * sprites[jobs[b].sprite].height - sprites[jobs[a].sprite].width * sprites[jobs[a].sprite].height || a - b);
  await Promise.all(Array.from({ length: threads }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const next = () => { if (wanted.length) worker.postMessage(wanted.shift()); else { worker.terminate(); done(); } };
    worker.on("message", ({ job, pictures }) => { drawn.set(`${jobs[job].sprite} ${jobs[job].frame}`, pictures); next(); });
    worker.on("error", fail);
    next();
  })));

  // Cut off the edges that are empty in all frames.
  sprites.forEach((s, i) => {
    if (!s.anchor || !drawn.has(`${i} 0`)) return;
    const all = Array.from({ length: s.frames }, (_, k) => drawn.get(`${i} ${k}`)), { width: w, height: h } = all[0][0];
    let [left, top, right, bottom] = [w, h, 0, 0];
    for (const [{ bytes }] of all) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bytes[(y * w + x) * 4 + 3] > 5) { left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1); }
    if (left === 0 || top === 0 || right === w || bottom === h) console.log(`${s.name} reaches the edge of its picture: ${left} ${top} ${w - right} ${h - bottom}`);
    for (const pictures of all) pictures.forEach((p, t) => {
      const bytes = new Uint8Array((right - left) * (bottom - top) * 4);
      for (let y = top; y < bottom; y++) bytes.set(p.bytes.subarray((y * w + left) * 4, (y * w + right) * 4), (y - top) * (right - left) * 4);
      pictures[t] = { width: right - left, height: bottom - top, bytes };
    });
    s.width = (right - left) / s.density; s.height = (bottom - top) / s.density;
    s.anchor = [s.anchor[0] - left / s.density, s.anchor[1] - top / s.density];
  });

  // Each sprite is a block of frames. Blocks go on shelves, tallest first.
  const blocks = sprites.flatMap((s, i) => {
    if (only && !only.includes(s.name)) return [];
    const [first] = drawn.get(`${i} 0`);
    return s.teams.map((_, team) => {
      const columns = Math.min(s.columns ?? s.frames, s.frames);
      return { s, i, team, columns, w: first.width, h: first.height, width: columns * first.width, height: Math.ceil(s.frames / columns) * first.height, name: s.teams.length > 1 ? `${s.name}_${TEAMS[team]}` : s.name };
    });
  }).sort((a, b) => b.height - a.height || (a.name < b.name ? -1 : 1));
  // A block goes on the first shelf with room for it. A gap keeps neighbours from showing.
  const shelves = [], wide = only ? Math.max(1600, ...blocks.map((b) => b.width)) : WIDTH;
  let HEIGHT = 0;
  for (const b of blocks) {
    // Within a shelf, blocks stand on each other where there is room.
    let place = shelves.flatMap((s) => s.stacks.map((k) => ({ s, k }))).find(({ s, k }) => b.width <= k.w && k.y + b.height <= s.y + s.h);
    if (!place) {
      let s = shelves.find((v) => v.x + b.width <= wide && b.height <= v.h);
      if (!s) shelves.push((s = { x: 0, y: HEIGHT, h: b.height, stacks: [] })), (HEIGHT += b.height + 2);
      const k = { x: s.x, y: s.y, w: b.width };
      s.stacks.push(k); s.x += b.width + 2;
      place = { s, k };
    }
    b.at = [place.k.x, place.k.y];
    place.k.y += b.height + 2;
  }
  const image = Buffer.alloc(wide * HEIGHT * 4);
  for (const b of blocks) {
    for (let frame = 0; frame < b.s.frames; frame++) {
      const { bytes } = drawn.get(`${b.i} ${frame}`)[b.team], left = b.at[0] + (frame % b.columns) * b.w, up = b.at[1] + Math.floor(frame / b.columns) * b.h;
      for (let row = 0; row < b.h; row++) image.set(bytes.subarray(row * b.w * 4, (row + 1) * b.w * 4), ((up + row) * wide + left) * 4);
    }
  }
  if (only) for (let i = 0; i < image.length; i += 4) { const a = image[i + 3] / 255; [104, 128, 58].forEach((v, k) => { image[i + k] = image[i + k] * a + v * (1 - a); }); image[i + 3] = 255; }
  const file = png(wide, HEIGHT, image), folder = fileURLToPath(new URL(".", import.meta.url));
  writeFileSync(only ? process.argv[3] : `${folder}art.png`, file);
  if (!only) {
    const list = blocks.sort((a, b) => (a.name < b.name ? -1 : 1)).map((b) => {
      const entry = { at: b.at, size: [b.w, b.h] };
      if (b.s.frames > 1) entry.frames = b.s.frames;
      if (b.columns < b.s.frames) entry.columns = b.columns;
      if (b.s.tile) entry.tile = b.s.tile;
      return `    ${JSON.stringify(b.name)}: ${JSON.stringify(entry)}`;
    });
    const number = (v) => String(Number(v.toFixed(3)));
    writeFileSync(`${folder}art.lua`, `-- Written by make.mjs. For each picture: its size in the world, and which point of it stands on
-- the ground.
return {
${sprites.map((s) => `  ${s.name} = { w = ${number(s.width)}, h = ${number(s.height)}, x = ${number(s.anchor?.[0] ?? s.width / 2)}, y = ${number(s.anchor?.[1] ?? s.height / 2)} },`).sort().join("\n")}
}
`);
    const { sprites: _, image: __, entities, ...rest } = JSON.parse(readFileSync(`${folder}game.json`, "utf8"));
    const lines = Object.entries({ ...rest, image: "art.png" }).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    writeFileSync(`${folder}game.json`, `{\n${lines.join("\n")}\n  "sprites": {\n${list.join(",\n")}\n  },\n  "entities": ${JSON.stringify(entities)}\n}\n`);
  }
  const area = blocks.reduce((sum, b) => sum + b.width * b.height, 0);
  console.log(`${blocks.length} sprites, ${jobs.length} frames, ${wide} by ${HEIGHT}, ${Math.round((100 * area) / wide / HEIGHT)}% used, ${(file.length / 1e6).toFixed(1)} MB, ${Math.round((Date.now() - start) / 1000)} s`);
}

function png(width, height, rgba) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (data) => { let c = 0xffffffff; for (const b of data) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const stride = width * 4, raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    // The filter that leaves the smallest numbers: none, left, above or Paeth.
    let best = Infinity;
    for (const filter of [0, 1, 2, 4]) {
      const line = Buffer.alloc(stride + 1);
      line[0] = filter;
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const at = y * stride + i, a = i >= 4 ? rgba[at - 4] : 0, b = y ? rgba[at - stride] : 0, c = i >= 4 && y ? rgba[at - stride - 4] : 0;
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        const guess = [0, a, b, 0, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
        const v = (rgba[at] - guess) & 255;
        line[i + 1] = v;
        sum += v < 128 ? v : 256 - v;
      }
      if (sum < best) { best = sum; line.copy(raw, y * (stride + 1)); }
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
