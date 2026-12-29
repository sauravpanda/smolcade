// Draws all pictures of Wickwork and writes them, their sizes (art.lua) and their places in
// the images (game.json) into games/factory. No picture comes from anywhere else.
//
//     node experiments/factory/look/make.mjs                # everything
//     node experiments/factory/look/make.mjs kiln,good      # draws these again, takes the rest from the cache
//
// THREADS=4 sets how many threads draw. The cache is in target/factory-look.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { DOWN, render, UP } from "../../smolony/look/render.mjs";
import { grass } from "../../smolony/look/ground.mjs";
import { png } from "../../smolony/look/png.mjs";
import * as F from "./flat.mjs";
import * as S from "./shapes.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url)), CACHE = `${root}target/factory-look`;

// Lays pictures of the same size over each other, the first at the bottom.
function stack(...pictures) {
  const { width, height } = pictures[0], bytes = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (const p of pictures) {
      const k = p.bytes[i * 4 + 3] / 255, all = k + a * (1 - k);
      if (k === 0) continue;
      r = (p.bytes[i * 4] * k + r * a * (1 - k)) / all; g = (p.bytes[i * 4 + 1] * k + g * a * (1 - k)) / all; b = (p.bytes[i * 4 + 2] * k + b * a * (1 - k)) / all;
      a = all;
    }
    bytes.set([Math.round(r), Math.round(g), Math.round(b), Math.round(a * 255)], i * 4);
  }
  return { width, height, bytes };
}

const sprites = [];
// `width` and `height` in pixels of the game, `x` and `y` where its anchor is.
const add = (name, sheet, width, height, x, y, frames, columns, density, draw) => sprites.push({ name, sheet, width, height, x, y, frames, columns, density, draw });
const solid = (shapes, width, height, anchor, density, more) => render(shapes, { width, height, anchor, density, samples: 3, rays: 4, ...more });
const GOODS = ["wax", "sand", "ore", "candle", "glass", "copper", "lamp", "mirror", "lantern", "beacon"];

add("ground", "land", 480, 320, 0, 0, 1, 1, 3, () => F.ground(3, grass(3)));
for (const kind of ["wax", "sand", "ore"]) add(`field_${kind}`, "land", 52, 52, 26, 26, 3, 3, 4, (i) => stack(F.soil(kind, i, 52, 52, 4), solid(S.field(kind, i), 52, 52, [26, 26], 4)));
add("rock", "land", 48, 44, 22, 24, 2, 2, 4, (i) => solid(S.rock(i), 48, 44, [22, 24], 4));
add("pier", "land", 48, 116, 16, 58, 1, 1, 4, () => solid(S.pier(), 48, 116, [16, 58], 4));
add("lighthouse", "land", 72, 88, 32, 70, 2, 2, 4, (i) => solid(S.lighthouse(i === 1), 72, 88, [32, 70], 4));
add("buoy", "land", 32, 32, 14, 24, 4, 4, 4, (i) => stack(solid(S.buoy(i > 0), 32, 32, [14, 24], 4, { shadow: 0.35 }), ...(i ? [F.lampHalo(32, 32, 14, 24 - 14.4 * UP, 0.8 + 0.1 * i, 4)] : [])));
add("boat", "land", 40, 48, 18, 28, 1, 1, 4, () => solid(S.boat(), 40, 48, [18, 28], 4, { shadow: 0.35 }));
add("wave", "land", 26, 8, 13, 4, 8, 4, 3, (i) => F.wave(i, 3));

add("belt", "works", 32, 32, 16, 16, 224, 16, 4, (i) => F.belts(i, 4));
add("bridge", "works", 32, 44, 16, 22, 16, 16, 4, (i) => F.bridge(i, 4));
add("chute", "works", 40, 40, 20, 20, 4, 4, 4, (i) => F.chute(i, 4));
const machine = (name, make, more) => add(name, "works", 52, 52, 20, 34, 9, 9, 5, (i) => { const p = solid(make(i), 52, 52, [20, 34], 5); return more ? more(p, i) : p; });
machine("digger", S.digger);
machine("kiln", S.kiln, (p, i) => (i ? stack(p, F.smoke(52, 52, 24.6, 34 - 7 * DOWN - 25 * UP, (i - 1) / 8, 5)) : p));
machine("bench", S.bench);
machine("smith", S.smith);
add("splitter", "works", 36, 36, 16, 17, 8, 8, 5, (i) => solid(S.splitter(i), 36, 36, [16, 17], 5));
add("good", "works", 27, 22, 10, 12.5, 10, 10, 6, (i) => solid(S.GOODS[GOODS[i]](), 27, 22, [10, 17], 6, { shadow: 0.5 }));

add("top", "screen", 480, 66, 0, 0, 1, 1, 3, () => F.top(3));
add("bottom", "screen", 480, 62, 0, 0, 1, 1, 3, () => F.bottom(3));
add("panel", "screen", 400, 236, 200, 118, 1, 1, 3, () => F.panel(3));
add("button", "screen", 80, 62, 40, 31, 3, 3, 3, (i) => F.button(i, 3));
const icons = [["digger", S.digger], ["kiln", S.kiln], ["splitter", S.splitter], ["bench", S.bench], ["smith", S.smith]];
add("icon", "screen", 34, 34, 17, 17, 10, 10, 5, (i) => (i < 5 ? solid(icons[i][1](i === 2 ? 0 : 1), 34, 34, [15.5, i === 2 ? 17 : 22.5], 5, { shadow: 0.3 }) : F.sign(i, 5)));
add("coin", "screen", 24, 24, 12, 12, 1, 1, 4, () => F.coin(4));
add("bubble", "screen", 26, 28, 10, 27, 4, 4, 5, (i) => F.bubble(i, 5));
add("pips", "screen", 32, 32, 16, 16, 2, 2, 5, (i) => F.pips(i, 5));
add("ring", "screen", 40, 40, 20, 20, 2, 2, 4, (i) => F.ring(i, 4));
add("hand", "screen", 30, 34, 6, 5, 1, 1, 4, () => F.hand(4));
add("beam", "screen", 260, 130, 130, 65, 16, 4, 1.5, (i) => F.beam(i, 1.5));

if (!isMainThread) {
  parentPort.on("message", ({ sprite, frame, sheet }) => {
    parentPort.postMessage(sheet ? png(sheet.width, sheet.height, Buffer.from(sheet.picture)) : { sprite, frame, picture: sprites[sprite].draw(frame) });
  });
} else {
  const start = Date.now(), only = process.argv[2]?.split(",");
  mkdirSync(CACHE, { recursive: true });
  const file = (s) => `${CACHE}/${s.name}.raw`;
  const jobs = [];
  sprites.forEach((s, sprite) => {
    s.drawn = [];
    s.w = Math.round(s.width * s.density); s.h = Math.round(s.height * s.density);
    const size = s.w * s.h * 4;
    if (only && !only.includes(s.name) && existsSync(file(s))) {
      const data = readFileSync(file(s));
      if (data.length === size * s.frames) { for (let i = 0; i < s.frames; i++) s.drawn.push(data.subarray(i * size, (i + 1) * size)); return; }
    }
    s.fresh = true;
    for (let frame = 0; frame < s.frames; frame++) jobs.push({ sprite, frame });
  });
  await Promise.all(Array.from({ length: Math.min(Number(process.env.THREADS ?? 4), jobs.length) }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const next = () => { if (jobs.length) worker.postMessage(jobs.shift()); else { worker.terminate(); done(); } };
    worker.on("message", ({ sprite, frame, picture }) => { sprites[sprite].drawn[frame] = Buffer.from(picture.bytes); next(); });
    worker.on("error", fail);
    next();
  })));
  for (const s of sprites) if (s.fresh) writeFileSync(file(s), Buffer.concat(s.drawn));

  // One image for each sheet, with its sprites below each other. Narrow ones share a row.
  const GAP = 2, places = {}, encoding = [];
  for (const sheet of ["land", "works", "screen"]) {
    const own = sprites.filter((s) => s.sheet === sheet).map((s) => ({ s, w: s.w * s.columns, h: s.h * Math.ceil(s.frames / s.columns) })).sort((a, b) => b.h - a.h || b.w - a.w);
    const wide = Math.max(2048, ...own.map((o) => o.w)), rows = [];
    let height = 0;
    for (const o of own) {
      let row = rows.find((r) => r.x + o.w <= wide && r.h >= o.h);
      if (!row) { row = { x: 0, y: height, h: o.h }; rows.push(row); height += o.h + GAP; }
      places[o.s.name] = [row.x, row.y];
      row.x += o.w + GAP;
    }
    const width = Math.max(...rows.map((r) => r.x)) - GAP, out = `${root}games/factory/${sheet}.png`;
    if (!own.some(({ s }) => s.fresh) && existsSync(out)) continue; // nothing new in it
    const picture = Buffer.alloc(width * height * 4);
    for (const { s } of own) s.drawn.forEach((bytes, i) => {
      const x = places[s.name][0] + (i % s.columns) * s.w, y = places[s.name][1] + Math.floor(i / s.columns) * s.h;
      for (let k = 0; k < s.h; k++) bytes.copy(picture, ((y + k) * width + x) * 4, k * s.w * 4, (k + 1) * s.w * 4);
    });
    encoding.push(new Promise((done, fail) => {
      const worker = new Worker(fileURLToPath(import.meta.url));
      worker.on("error", fail);
      worker.on("message", (data) => {
        writeFileSync(out, data);
        console.log(`${sheet}.png: ${width} by ${height}, ${Math.round(data.length / 1024)} KB`);
        worker.terminate();
        done();
      });
      worker.postMessage({ sheet: { width, height, picture } });
    }));
  }
  await Promise.all(encoding);
  const lines = sprites.map((s) => `    "${s.name}": { "image": "${s.sheet}.png", "at": [${places[s.name]}], "size": [${s.w}, ${s.h}]${s.frames > 1 ? `, "frames": ${s.frames}, "columns": ${s.columns}` : ""} }`);
  writeFileSync(`${root}games/factory/game.json`, `{\n  "name": "Wickwork",\n  "size": [480, 448],\n  "background": "#16223a",\n  "font": "sans",\n  "sprites": {\n${lines.join(",\n")}\n  },\n  "entities": {}\n}\n`);
  writeFileSync(`${root}games/factory/art.lua`, `-- Written by experiments/factory/look/make.mjs: the size of each picture in the game, and where in\n-- it the place is that it stands on.\nreturn {\n${sprites.map((s) => `  ${s.name} = { w = ${s.width}, h = ${s.height}, x = ${s.x}, y = ${s.y} },`).join("\n")}\n}\n`);
  console.log(`${sprites.length} sprites, ${Math.round((Date.now() - start) / 1000)} s`);
}
