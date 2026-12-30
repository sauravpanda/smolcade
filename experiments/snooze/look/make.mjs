// Draws all pictures of Five More Minutes and writes them, their sizes (art.lua) and their places in
// the images (game.json) into games/snooze. No picture comes from anywhere else.
//
//     node experiments/snooze/look/make.mjs                # everything
//     node experiments/snooze/look/make.mjs jar,drip       # draws these again, takes the rest from the cache
//
// THREADS=3 sets how many threads draw. The cache is in target/snooze-look.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { render } from "../../smolony/look/render.mjs";
import { png } from "../../smolony/look/png.mjs";
import * as F from "./flat.mjs";
import * as S from "./shapes.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url)), CACHE = `${root}target/snooze-look`, GAME = `${root}games/snooze`;
const sprites = [];
// `width` and `height` in pixels of the game, `x` and `y` where its anchor is.
const add = (name, sheet, width, height, x, y, frames, columns, density, draw) => sprites.push({ name, sheet, width, height, x, y, frames, columns, density, draw });
const solid = (shapes, width, height, anchor, density, more) => render(shapes, { width, height, anchor, density, samples: 3, rays: 4, shadow: 0.5, ...more });
const TOYS = ["jar", "globe", "sock", "fan", "box", "jack"];

// A ghost is what the toy was, in pale moonlight and half see-through.
function ghostly(p) {
  const bytes = new Uint8Array(p.bytes);
  for (let i = 0; i < bytes.length; i += 4) {
    const light = (bytes[i] * 0.35 + bytes[i + 1] * 0.5 + bytes[i + 2] * 0.15) / 255, dark = light < 0.12;
    bytes[i] = 70 + 130 * light ** 1.5; bytes[i + 1] = 60 + 195 * light ** 1.5; bytes[i + 2] = 200 + 55 * light;
    bytes[i + 3] = Math.round(bytes[i + 3] * (dark ? 0.4 : 0.62));
  }
  return { ...p, bytes };
}

// Shadows that would be cut off at the edge of a picture fade out before it.
function soften(bytes, w, h) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, edge = Math.min(x, w - 1 - x, h - 1 - y) / (w * 0.2);
    if (edge < 1 && bytes[i + 3] < 170 && bytes[i] < 60 && bytes[i + 1] < 66 && bytes[i + 2] < 80) bytes[i + 3] *= edge * edge * (3 - 2 * edge);
  }
}

// Frames of a toy: 5 looks (new, path 1 at levels 2 and 3, path 2 at levels 2 and 3), each at rest and twice at work.
for (const kind of TOYS) add(kind, "toys", 48, 60, 24, 44, 15, 15, 3.5, (i) => solid(S.TOYS[kind](Math.floor(i / 3), i % 3), 48, 60, [24, 44], 3.5));
for (const kind of TOYS) add(`ghost_${kind}`, "toys", 48, 60, 24, 44, 5, 15, 3, (i) => ghostly(solid(S.TOYS[kind](i, 1), 48, 60, [24, 44], 3, { shadow: 0 })));

// Frames of a noise: 4 steps to the right, then 4 to the left.
const noise = (kind, w, h, x, y, density, more) => add(kind, "noises", w, h, x, y, 8, 8, density, (i) => solid(S.NOISES[kind]((i % 4) / 4, i < 4 ? 1 : -1), w, h, [x, y], density, more));
noise("drip", 30, 30, 14, 22, 4); noise("tick", 34, 32, 17, 24, 4); noise("bin", 34, 40, 16, 30, 4); noise("chirp", 42, 32, 21, 40, 4, { shadow: 0 });
noise("ringer", 36, 40, 17, 31, 4); noise("ding", 22, 22, 10, 16, 4); noise("mug", 42, 40, 20, 30, 4);
noise("rooster", 76, 72, 38, 54, 3.5); noise("vacuum", 76, 58, 38, 38, 3.5); noise("alarm", 64, 78, 31, 58, 3.5);
add("sleeper", "bed", 84, 60, 30, 48, 4, 4, 4, (i) => solid(S.sleeper(i), 84, 60, [30, 48], 4));
add("cat", "bed", 84, 88, 40, 46, 4, 4, 3.5, (i) => solid(S.cat(i), 84, 88, [40, 46], 3.5));
add("teddy", "bed", 44, 52, 21, 38, 2, 2, 4, (i) => solid(S.teddy(i), 44, 52, [21, 38], 4));
add("ball", "noises", 18, 18, 8, 12, 1, 1, 4, () => solid(S.bouncer(), 18, 18, [8, 12], 4, { shadow: 0 }));

const YARN = [["#ffd23f", "#f5a52c"], ["#ff8fb8", "#e0628f"], ["#8fdcff", "#5ab4e6"], ["#a9e87c", "#74c04e"]];
add("title1", "bed", 330, 62, 165, 56, 1, 1, 3, () => solid(S.words("FIVE MORE", 3.9, YARN, 3.5), 330, 62, [165, 56], 3, { shadow: 0.7 }));
add("title2", "bed", 330, 70, 165, 62, 1, 1, 3, () => solid(S.words("MINUTES", 4.7, [...YARN].reverse(), 4), 330, 70, [165, 62], 3, { shadow: 0.7 }));

add("patch", "bed", 40, 40, 20, 20, 24, 8, 3, (i) => F.patch(i, 3));
add("stitch", "bed", 40, 40, 20, 20, 64, 16, 2, (i) => F.stitch(i, 2));
add("head", "bed", 400, 94, 0, 0, 1, 1, 2.5, () => F.head(2.5));
add("pillow", "bed", 130, 56, 65, 28, 1, 1, 3, () => F.pillow(3));
add("foot", "bed", 400, 132, 0, 0, 1, 1, 2.5, () => F.foot(2.5));

add("panel", "screen", 380, 480, 190, 240, 1, 1, 2, () => F.panel(2));
const BUTTONS = { b_toy: [67, 61, "blue"], b_snooze: [146, 51, "plum"], b_early: [170, 51, "green"], b_speed: [84, 51, "blue"], b_path: [134, 61, "blue"], b_card: [340, 78, "card"], b_wide: [280, 50, "plum"], b_menu: [40, 38, "wood"] };
for (const [name, [w, h, face]] of Object.entries(BUTTONS)) add(name, "screen", w, h, 0, 0, 3, 3, 2.5, (i) => F.button(w, h, face)(i, 2.5));
add("sign", "screen", 26, 26, 13, 13, 12, 12, 4, (i) => F.sign(i, 4));

add("reach", "effects", 128, 128, 64, 64, 2, 2, 2, (i) => F.reach(i, 2));
add("spot", "effects", 44, 44, 22, 22, 3, 3, 3, (i) => F.spot(i, 3));
add("frost", "effects", 34, 18, 17, 9, 2, 2, 3, (i) => F.frost(i, 3));
add("drowsy", "effects", 22, 22, 4, 22, 4, 4, 4, (i) => F.drowsy(i, 4));
add("hand", "effects", 34, 38, 7, 6, 1, 1, 4, () => F.hand(4));
add("puff", "effects", 64, 64, 32, 32, 7, 7, 2.5, (i) => F.puff(i, 2.5));
add("bang", "effects", 128, 100, 64, 50, 7, 7, 2, (i) => F.bang(i, 2));
add("bolt", "effects", 64, 64, 32, 32, 32, 16, 2, (i) => F.bolt(i, 2));
add("wave", "effects", 128, 128, 64, 64, 7, 7, 1.5, (i) => F.wave(i, 1.5));
add("gust", "effects", 128, 128, 64, 64, 7, 7, 1.5, (i) => F.gust(i, 1.5));
add("fly", "effects", 20, 20, 10, 10, 4, 4, 3, (i) => F.fly(i, 3));
add("shadow", "effects", 24, 12, 12, 6, 1, 1, 3, () => F.shadow(3));
add("clock", "effects", 120, 120, 60, 60, 12, 6, 2, (i) => F.clock(i, 2));
add("dawn", "effects", 400, 440, 0, 0, 8, 8, 0.25, (i) => F.dawn(i, 1));
add("dream", "effects", 400, 440, 0, 0, 4, 4, 0.25, (i) => F.dream(i, 1));
add("streaks", "effects", 400, 440, 0, 0, 6, 6, 0.25, (i) => F.streaks(i, 1));
const RECOLOR = ["puff", "wave"];

if (!isMainThread) {
  parentPort.on("message", ({ sprite, frame, sheet }) => {
    parentPort.postMessage(sheet ? png(sheet.width, sheet.height, Buffer.from(sheet.picture)) : { sprite, frame, picture: sprites[sprite].draw(frame) });
  });
} else {
  const start = Date.now(), only = process.argv[2]?.split(",");
  mkdirSync(CACHE, { recursive: true });
  const file = (s) => `${CACHE}/${s.name}.raw`, jobs = [];
  sprites.forEach((s, sprite) => {
    s.drawn = [];
    s.w = Math.round(s.width * s.density); s.h = Math.round(s.height * s.density);
    const size = s.w * s.h * 4;
    if (only && !only.some((name) => name === s.name || `ghost_${name}` === s.name) && existsSync(file(s))) {
      const data = readFileSync(file(s));
      if (data.length === size * s.frames) { for (let i = 0; i < s.frames; i++) s.drawn.push(data.subarray(i * size, (i + 1) * size)); return; }
    }
    s.fresh = true;
    for (let frame = 0; frame < s.frames; frame++) jobs.push({ sprite, frame });
  });
  const work = (then) => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    worker.on("error", fail);
    then(worker, () => { worker.terminate(); done(); });
  });
  await Promise.all(Array.from({ length: Math.min(Number(process.env.THREADS ?? 3), jobs.length) }, () => work((worker, done) => {
    const next = () => (jobs.length ? worker.postMessage(jobs.shift()) : done());
    worker.on("message", ({ sprite, frame, picture }) => {
      const s = sprites[sprite];
      if (picture.width !== s.w || picture.height !== s.h) throw new Error(`${s.name} is ${picture.width} by ${picture.height}, not ${s.w} by ${s.h}`);
      s.drawn[frame] = Buffer.from(picture.bytes); next();
    });
    next();
  })));
  for (const s of sprites) if (s.fresh) writeFileSync(file(s), Buffer.concat(s.drawn));

  // One image for each sheet, with its sprites below each other. Narrow ones share a row.
  const GAP = 2, places = {}, encoding = [];
  for (const sheet of new Set(sprites.map((s) => s.sheet))) {
    const own = sprites.filter((s) => s.sheet === sheet).map((s) => ({ s, w: s.w * s.columns, h: s.h * Math.ceil(s.frames / s.columns) })).sort((a, b) => b.h - a.h || b.w - a.w);
    const wide = Math.max(2048, ...own.map((o) => o.w)), rows = [];
    let height = 0;
    for (const o of own) {
      let row = rows.find((r) => r.x + o.w <= wide && r.h >= o.h);
      if (!row) { row = { x: 0, y: height, h: o.h }; rows.push(row); height += o.h + GAP; }
      places[o.s.name] = [row.x, row.y];
      row.x += o.w + GAP;
    }
    const width = Math.max(...rows.map((r) => r.x)) - GAP, out = `${GAME}/${sheet}.png`;
    if (!own.some(({ s }) => s.fresh) && existsSync(out)) continue; // nothing new in it
    const picture = Buffer.alloc(width * height * 4);
    for (const { s } of own) s.drawn.forEach((drawn, i) => {
      const bytes = Buffer.from(drawn);
      if (/solid/.test(s.draw) && !s.name.startsWith("title")) soften(bytes, s.w, s.h);
      const x = places[s.name][0] + (i % s.columns) * s.w, y = places[s.name][1] + Math.floor(i / s.columns) * s.h;
      for (let k = 0; k < s.h; k++) bytes.copy(picture, ((y + k) * width + x) * 4, k * s.w * 4, (k + 1) * s.w * 4);
    });
    encoding.push(work((worker, done) => {
      worker.on("message", (data) => { writeFileSync(out, data); console.log(`${sheet}.png: ${width} by ${height}, ${Math.round(data.length / 1024)} KB`); done(); });
      worker.postMessage({ sheet: { width, height, picture } });
    }));
  }
  await Promise.all(encoding);
  const lines = sprites.map((s) => `    "${s.name}": { "image": "${s.sheet}.png", "at": [${places[s.name]}], "size": [${s.w}, ${s.h}]${s.frames > 1 ? `, "frames": ${s.frames}, "columns": ${s.columns}` : ""}${RECOLOR.includes(s.name) ? `, "recolor": true` : ""} }`);
  writeFileSync(`${GAME}/game.json`, `{\n  "name": "Five More Minutes",\n  "size": [400, 660],\n  "background": "#1a1830",\n  "font": "sans",\n  "sprites": {\n${lines.join(",\n")}\n  },\n  "entities": {}\n}\n`);
  writeFileSync(`${GAME}/art.lua`, `-- Written by experiments/snooze/look/make.mjs: the size of each picture in the game, and where in\n-- it the place is that it stands on.\nreturn {\n${sprites.map((s) => `  ${s.name} = { w = ${s.width}, h = ${s.height}, x = ${s.x}, y = ${s.y} },`).join("\n")}\n}\n`);
  console.log(`${sprites.length} sprites, ${Math.round((Date.now() - start) / 1000)} s`);
}
