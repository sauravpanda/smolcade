// Renders all pictures of Smolony into games/smolony/art.png, and lists them in its
// game.json. No picture comes from anywhere else.
//
//     node experiments/smolony/art/make.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { deflateSync } from "node:zlib";
import * as M from "./materials.mjs";
import { barracks, berries, cavalry, gold, house, ICONS, musketeer, PEOPLE, pikeman, POSES, rocks, scaffold, settler, town, trees, WOODS } from "./models.mjs";
import { ball, hash, noise, paint, placed, render, rod } from "./render.mjs";

const DENSITY = 3; // image pixels for each game pixel
const THREADS = 3;
const TEAM_NAMES = ["blue", "red"];

// ---- Flat pictures

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
const shade = (c, k) => c.map((v) => clamp(v * k));

// Noise that repeats after `size` game pixels, for tiles without seams.
function wrapped(x, y, cells, size, seed) {
  const u = (x / size) * cells, v = (y / size) * cells;
  const X = Math.floor(u), Y = Math.floor(v), f = (t) => t * t * (3 - 2 * t);
  const at = (i, j) => hash((i + cells) % cells, (j + cells) % cells, seed);
  const p = f(u - X), q = f(v - Y);
  return (at(X, Y) * (1 - p) + at(X + 1, Y) * p) * (1 - q) + (at(X, Y + 1) * (1 - p) + at(X + 1, Y + 1) * p) * q;
}
const TILE = 160;
function grass(x, y) {
  x %= TILE; y %= TILE;
  const broad = wrapped(x, y, 5, TILE, 1) * 0.6 + wrapped(x, y, 13, TILE, 2) * 0.4;
  const fine = wrapped(x, y, 60, TILE, 3), blades = wrapped(x * 1, y, 160, TILE, 4) * 0.6 + wrapped(x, y, 110, TILE, 5) * 0.4;
  let c = mix(rgb("#66803a"), rgb("#8b9a4c"), smooth(0.25, 0.75, broad));
  c = mix(c, rgb("#a39a5a"), 0.5 * smooth(0.62, 0.9, wrapped(x, y, 9, TILE, 6)));
  return [...shade(c, 0.76 + 0.24 * fine + 0.26 * blades), 1];
}
function dirt(w, h, seed, color, strength) {
  return (x, y) => {
    const dx = (x / w - 0.5) * 2, dy = (y / h - 0.5) * 2;
    const edge = Math.hypot(dx, dy) + (noise(x * 0.16, y * 0.16, seed) - 0.5) * 0.75 + (noise(x * 0.6, y * 0.6, seed) - 0.5) * 0.3;
    const grain = 0.8 + 0.22 * noise(x * 0.5, y * 0.5, seed + 4) + 0.18 * noise(x * 2.6, y * 2.6, seed + 5);
    return [...shade(rgb(color), grain), strength * (1 - smooth(0.42, 0.86, edge))];
  };
}
function ring(w, h, color) {
  return (x, y) => {
    const r = Math.hypot((x / w - 0.5) * 2, (y / h - 0.5) * 2);
    const line = Math.exp(-(((r - 0.82) / 0.09) ** 2));
    return [...rgb(color), clamp(line + (r < 0.82 ? 0.16 : 0))];
  };
}
function smoke(frame, frames) {
  return (x, y) => {
    const t = (frame + 1) / frames, dx = (x - 8) / 8, dy = (y - 8) / 8;
    const r = Math.hypot(dx, dy) + (noise(x * 0.45, y * 0.45, frame * 3) - 0.5) * 0.7;
    const body = 1 - smooth(0.12 + 0.35 * t, 0.42 + 0.5 * t, r);
    const flash = frame === 0 ? 1 - smooth(0.05, 0.35, Math.hypot(dx, dy)) : 0;
    const c = mix(shade([0.97, 0.95, 0.9], 0.82 + 0.25 * noise(x * 0.5, y * 0.5, 9) - dy * 0.12), [1, 0.86, 0.4], flash);
    return [...c, Math.max(flash, body * (1 - t * 0.82) * 0.9)];
  };
}
function fire(frame, frames) {
  return (x, y) => {
    const up = (24 - y) / 24, k = frame / frames;
    const wobble = (noise(x * 0.3, y * 0.22 + frame * 1.7, 3) - 0.5) * (2 + up * 9);
    const dx = Math.abs(x - 8 + wobble) / 8;
    const flame = 1 - smooth(0.1, 0.55 * (1 - up * 1.25) + 0.12, dx) - smooth(0.55, 0.8, up);
    const cloud = (1 - smooth(0.2, 0.8, dx)) * smooth(0.35, 0.6, up) * (1 - smooth(0.7, 1, up)) * (0.5 + 0.5 * noise(x * 0.4, y * 0.3 + k * 6, 8));
    const c = mix(mix(rgb("#ff5a12"), rgb("#ffd34d"), smooth(0.1, 0.9, flame)), rgb("#3a3430"), clamp(cloud - flame));
    return [...c, clamp(Math.max(flame * 1.6, cloud * 0.6))];
  };
}

// Dark wood with a gold edge. `states`: usable, special, not usable.
const PANEL = 120;
function board(x, y) {
  const row = Math.floor(y / 12), grain = wrapped(x, y * 5, 24, PANEL, 11 + row) * 0.6 + wrapped(x * 4 % PANEL, y * 8 % PANEL, 40, PANEL, 12) * 0.4;
  const seam = Math.abs(y / 12 - Math.round(y / 12)) < 0.05 ? 0.5 : 1;
  return [...shade(rgb("#4a3220"), (0.62 + 0.5 * grain + 0.1 * hash(row, 4)) * seam), 1];
}
function button(w, h, state) {
  const inner = [rgb("#3b4f63"), rgb("#7a5a1c"), rgb("#38342e")][state], edge = [rgb("#c79a4b"), rgb("#ffe08a"), rgb("#6d6250")][state];
  return (x, y) => {
    const r = 3.4, dx = Math.max(r - x, x - (w - r), 0), dy = Math.max(r - y, y - (h - r), 0);
    const inside = r - Math.hypot(dx, dy) - Math.max(0, 0), depth = Math.min(inside, x, y, w - x, h - y);
    const alpha = smooth(-0.1, 0.2, depth);
    if (depth < 1.3) return [...shade(edge, (y < h / 2 ? 1.12 : 0.72) * (0.85 + 0.25 * smooth(0, 0.6, depth))), alpha];
    if (depth < 1.7) return [0.05, 0.04, 0.03, alpha];
    return [...shade(inner, (1.32 - 0.62 * (y / h)) * (0.92 + 0.16 * noise(x * 0.7, y * 2.4, state))), alpha];
  };
}
function scroll(w, h) {
  return (x, y) => {
    const ragged = (noise(x * 0.35, y * 0.35, 21) - 0.5) * 2.2, depth = Math.min(x, y, w - x, h - y) + ragged - 1.6;
    const c = mix(rgb("#9b7743"), rgb("#ecd9ab"), smooth(0, 9, depth));
    return [...shade(c, 0.93 + 0.1 * noise(x * 0.05, y * 0.05, 22) + 0.03 * noise(x * 1.7, y * 1.7, 23)), smooth(-0.3, 0.3, depth) * 0.97];
  };
}
const flat = (w, h, color, alpha = 1) => () => [...rgb(color), alpha];

function tuft(x, y, high, i, k) {
  const lean = (hash(i, k, 8) - 0.5) * 2, top = [x + lean, y, high];
  const blade = rod([x, y, 0], top, 0.32, 0.1, M.leaves(["#7d9440", "#93a04e", "#6c8638", "#a0a558"][i]));
  const flower = i === 3 && k < 4 ? [ball(top, [0.6, 0.6, 0.45], M.plain(["#f4e9c8", "#e8c84a", "#c86ab0", "#f4e9c8"][k]))] : [];
  return [blade, ...flower];
}

// ---- The list of sprites: size in game pixels, and a function that draws each frame

const sprites = [];
const add = (name, width, height, frames, draw, more = {}) => sprites.push({ name, width, height, frames, draw, ...more });
const solid = (shapes, width, height, anchor, options = {}) => render(shapes, { width, height, anchor, density: DENSITY, ...options });

// Units: 8 directions, clockwise on the screen from the right, and POSES frames for each.
for (const [name, model] of Object.entries(PEOPLE)) {
  add(name, 30, 30, 8 * POSES, (i) => solid(placed(model(i % POSES), [0, 0], (Math.floor(i / POSES) * Math.PI) / 4), 30, 30, [15, 20], { teams: 2 }), { teams: 2, columns: 2 * POSES });
}
// Buildings: two stages of building, and the finished one.
for (const [name, model, cells, high] of [["house", house, 2, 18], ["barracks", barracks, 3, 28], ["town", town, 4, 40]]) {
  const w = cells * 10 + 16, up = Math.ceil(high * 0.75) - cells * 2;
  add(name, w, cells * 10 + up + 8, 3, (i) => {
    if (i === 2) return solid(model(), w, cells * 10 + up + 8, [w / 2, cells * 5 + up], { teams: 2 });
    // The scaffold stands higher than the walls built so far.
    const built = high * [0.14, 0.42][i];
    const cut = model().filter((o) => o.at[2] - o.reach < built).map((o) => ({ ...o, below: built }));
    return solid([...cut, ...scaffold(cells * 4.6, high * 0.5)], w, cells * 10 + up + 8, [w / 2, cells * 5 + up], { teams: 2 });
  }, { teams: 2 });
}
add("trees", 40, 42, WOODS, (i) => solid(trees(i), 40, 42, [16, 28]));
add("berries", 32, 28, 1, () => solid(berries(), 32, 28, [14, 16]));
add("gold", 32, 28, 1, () => solid(gold(), 32, 28, [14, 16]));
for (let columns = 2; columns <= 4; columns++) {
  for (let rows = 2; rows <= 5; rows++) add(`rocks${columns}x${rows}`, columns * 10 + 14, rows * 10 + 12, 1, () => solid(rocks(columns, rows), columns * 10 + 14, rows * 10 + 12, [columns * 5 + 4, rows * 5 + 8]));
}
add("grass", TILE, TILE, 1, () => paint(TILE, TILE, DENSITY, grass), { tile: [TILE, TILE] });
add("dirt", 64, 64, 3, (i) => paint(64, 64, DENSITY, dirt(64, 64, 31 + i * 7, "#9c8255", 0.85), 1));
add("meadow", 96, 64, 3, (i) => paint(96, 64, DENSITY, dirt(96, 64, 3 + i * 7, ["#5b7a35", "#9da055", "#557236"][i], 0.5), 1));
add("tuft", 10, 10, 6, (i) => solid(i < 4
  ? Array.from({ length: 7 }, (_, k) => ({ k, a: hash(i, k) * 6.3, r: hash(i, k, 1) * 2 })).flatMap(({ k, a, r }) => tuft(Math.cos(a) * r, Math.sin(a) * r, 1.6 + 1.6 * hash(i, k, 2), i, k))
  : placed(rocks(2, 2).slice(0, 3), [0, 0], 0, 0.22), 10, 10, [5, 6], { shadow: 0.25 }));
add("ring", 14, 10, 2, (i) => paint(14, 10, DENSITY, ring(14, 10, ["#fff3a0", "#ff6a4a"][i])));
add("plot", 48, 48, 2, (i) => paint(48, 48, DENSITY, (x, y) => { const d = Math.min(x, y, 48 - x, 48 - y); return [...rgb(["#b8f0a8", "#ff7a60"][i]), d < 1 ? 0.95 : 0.28]; }));
add("smoke", 16, 16, 5, (i) => paint(16, 16, DENSITY, smoke(i, 5)));
add("fire", 16, 24, 6, (i) => paint(16, 24, DENSITY, fire(i, 6)));
add("ball", 4, 4, 1, () => paint(4, 4, DENSITY, (x, y) => [0.12, 0.1, 0.08, 1 - smooth(0.8, 1.3, Math.hypot(x - 2, y - 2))]));
add("board", PANEL, 60, 1, () => paint(PANEL, 60, DENSITY, board), { tile: [PANEL, 60] });
add("button", 60, 36, 3, (i) => paint(60, 36, DENSITY, button(60, 36, i)));
add("wide", 124, 36, 3, (i) => paint(124, 36, DENSITY, button(124, 36, i)));
add("scroll", 400, 190, 1, () => paint(400, 190, 1.5, scroll(400, 190)));
add("shade", 4, 4, 1, () => paint(4, 4, DENSITY, flat(4, 4, "#0c0a06", 0.35)));

// Icons for buttons and the stock.
const front = (shapes, zoom, high) => solid(placed(shapes, [0, 0], 0, zoom), 26, 30, [13, high], { samples: 3, shadow: 0.3 });
const icons = {
  settler: () => front(placed(settler(6), [-1.5, 0], 0.7), 1.75, 28),
  musketeer: () => front(placed(musketeer(0), [0, 0], 1.1), 1.8, 28),
  pikeman: () => front(placed(pikeman(0), [0, 0], 1.1), 1.7, 29),
  cavalry: () => front(placed(cavalry(4), [-1, 0], 0.5), 1.35, 27),
  house: () => front(house(), 1.1, 22),
  barracks: () => front(barracks(), 0.8, 22),
  army: () => front(ICONS.army(), 1.35, 27),
  idle: () => front(ICONS.idle(), 1.75, 20),
  retreat: () => front(ICONS.retreat(), 1.6, 27),
  ship: () => front(ICONS.ship(), 1.05, 24),
};
for (const [name, draw] of Object.entries(icons)) add(`icon_${name}`, 26, 30, 1, () => draw());
const small = (shapes, zoom, high) => solid(placed(shapes, [0, 0], 0, zoom), 14, 14, [7, high], { samples: 3, shadow: 0.25 });
for (const [name, zoom, high] of [["food", 1.1, 9], ["wood", 0.95, 10], ["gold", 1.05, 8.5], ["people", 0.72, 13]]) add(`good_${name}`, 14, 14, 1, () => small(ICONS[name](), zoom, high));

// ---- Drawing, in several threads

const jobs = sprites.flatMap((s, sprite) => Array.from({ length: s.frames }, (_, frame) => ({ sprite, frame })));
const draw = ({ sprite, frame }) => { const made = sprites[sprite].draw(frame); return Array.isArray(made) ? made : [made]; };

if (!isMainThread) {
  parentPort.on("message", (job) => parentPort.postMessage({ job, pictures: draw(jobs[job]) }));
} else {
  const only = process.argv[2]?.split(",");
  const wanted = jobs.map((_, i) => i).filter((i) => !only || only.includes(sprites[jobs[i].sprite].name));
  const drawn = new Map();
  await Promise.all(Array.from({ length: THREADS }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { argv: process.argv.slice(2) });
    const next = () => { if (wanted.length) worker.postMessage(wanted.shift()); else { worker.terminate(); done(); } };
    worker.on("message", ({ job, pictures }) => { drawn.set(`${jobs[job].sprite} ${jobs[job].frame}`, pictures); next(); });
    worker.on("error", fail);
    next();
  })));

  // Each sprite is a block of frames. Blocks go on shelves, tallest first.
  const blocks = sprites.flatMap((s, i) => {
    if (only && !only.includes(s.name)) return [];
    const [first] = drawn.get(`${i} 0`);
    return Array.from({ length: s.teams ?? 1 }, (_, team) => {
      const columns = Math.min(s.columns ?? s.frames, s.frames);
      return { s, i, team, columns, w: first.width, h: first.height, width: columns * first.width, height: Math.ceil(s.frames / columns) * first.height, name: s.teams ? `${s.name}_${TEAM_NAMES[team]}` : s.name };
    });
  }).sort((a, b) => b.height - a.height);
  const WIDTH = 2560;
  let x = 0, y = 0, shelf = 0;
  for (const b of blocks) {
    if (x + b.width > WIDTH) { x = 0; y += shelf + 2; shelf = 0; }
    b.at = [x, y];
    x += b.width + 2;
    shelf = Math.max(shelf, b.height);
  }
  const HEIGHT = y + shelf;
  const image = Buffer.alloc(WIDTH * HEIGHT * 4);
  for (const b of blocks) {
    for (let frame = 0; frame < b.s.frames; frame++) {
      const { bytes } = drawn.get(`${b.i} ${frame}`)[b.team];
      const left = b.at[0] + (frame % b.columns) * b.w, up = b.at[1] + Math.floor(frame / b.columns) * b.h;
      for (let row = 0; row < b.h; row++) image.set(bytes.subarray(row * b.w * 4, (row + 1) * b.w * 4), ((up + row) * WIDTH + left) * 4);
    }
  }
  const folder = only ? process.argv[3] : fileURLToPath(new URL("../../../games/smolony", import.meta.url));
  writeFileSync(`${folder}/art.png`, png(WIDTH, HEIGHT, image));
  const list = blocks.sort((a, b) => (a.name < b.name ? -1 : 1)).map((b) => {
    const entry = { at: b.at, size: [b.w, b.h] };
    if (b.s.frames > 1) entry.frames = b.s.frames;
    if (b.columns < b.s.frames) entry.columns = b.columns;
    if (b.s.tile) entry.tile = b.s.tile;
    return `    ${JSON.stringify(b.name)}: ${JSON.stringify(entry)}`;
  });
  if (!only) {
    const file = `${folder}/game.json`;
    const { sprites: _, image: __, entities, ...rest } = JSON.parse(readFileSync(file, "utf8"));
    const lines = Object.entries({ ...rest, image: "art.png" }).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    writeFileSync(file, `{\n${lines.join("\n")}\n  "sprites": {\n${list.join(",\n")}\n  },\n  "entities": ${JSON.stringify(entities)}\n}\n`);
  }
  console.log(`${blocks.length} sprites, ${jobs.length} frames, ${WIDTH} by ${HEIGHT}`);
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
