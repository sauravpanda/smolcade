// Draws all pictures of Second Helping and writes them, their sizes (art.lua) and their places in
// the images (game.json) into games/pudding. No picture comes from anywhere else.
//
//     node experiments/pudding/look/make.mjs                # everything
//     node experiments/pudding/look/make.mjs cat,coin       # draws these again, takes the rest from the cache
//     node experiments/pudding/look/make.mjs cat,coin --look look.png   # only a picture of these, to look at
//
// THREADS=4 sets how many threads draw. The cache is in target/pudding-look.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { png } from "../../smolony/look/png.mjs";
import * as F from "./flat.mjs";
import * as M from "./models.mjs";
import { forDye, placed, render } from "./render.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url)), CACHE = `${root}target/pudding-look`;
const sprites = [];
// `width` and `height` in units of the game, `x` and `y` where the thing's 0, 0 is in it.
const add = (name, sheet, width, height, x, y, frames, columns, density, draw, more = {}) => sprites.push({ name, sheet, width, height, x, y, frames, columns, density, draw, ...more });
const solid = (name, sheet, width, height, x, y, frames, columns, density, model, more = {}) => add(name, sheet, width, height, x, y, frames, columns, density, (i) => render(model(i), { width, height, anchor: [x, y], density, samples: 2, ...more }), more);
const flat = (name, sheet, width, height, frames, columns, density, draw, more) => add(name, sheet, width, height, width / 2, height / 2, frames, columns, density, (i) => draw(i, density), more);

// 16 turns for each of 4 moods. It rolls forward, which is to the right.
solid("pudding", "food", 36, 36, 18, 18, 64, 16, 4, (i) => M.pudding((-(i % 16) / 16) * Math.PI * 2, Math.floor(i / 16)), { samples: 3 });
add("leftover", "food", 36, 36, 18, 18, 16, 16, 4, (i) => forDye(() => render(M.leftover((-i / 16) * Math.PI * 2), { width: 36, height: 36, anchor: [18, 18], density: 4, samples: 3, fade: 0.9 })), { recolor: true });
solid("ant", "things", 34, 26, 16, 23, 4, 4, 4, M.ant);
solid("jelly", "things", 54, 34, 27, 29, 1, 1, 4, M.jelly);
solid("toaster", "things", 46, 50, 22, 46, 2, 2, 4, (i) => M.toaster(i));
solid("pepper", "things", 26, 46, 13, 43, 1, 1, 4, M.pepper);
solid("cat", "things", 94, 58, 46, 53, 2, 2, 4, (i) => M.cat(i));
solid("trolley", "things", 80, 52, 43, 48, 1, 1, 4, M.trolley);
solid("jam", "things", 80, 14, 40, 9, 1, 1, 4, M.jam);
solid("fork", "things", 30, 50, 15, 46, 1, 1, 4, M.fork);
solid("kettle", "things", 36, 18, 18, 14, 1, 1, 4, M.kettle);
solid("gull", "things", 42, 44, 20, 24, 4, 4, 4, M.gull);
solid("whip", "things", 62, 40, 30, 24, 1, 1, 4, M.whip);
solid("butter", "things", 34, 36, 17, 22, 4, 4, 4, M.butter);
solid("coin", "things", 16, 16, 8, 8, 8, 8, 5, M.coin);
solid("star", "things", 24, 24, 12, 12, 4, 4, 5, M.star);
// The spoon turns around its egg, from level to pulled down (0 to 8), and then up over it (9 to 12).
const ANGLE = (i) => (i <= 8 ? 0.06 + (i / 8) * 0.62 : 0.06 - ((i - 8) / 4) * 1.5);
solid("spoon", "things", 130, 130, 65, 65, 13, 5, 3, (i) => placed(M.spoon(0), [0, 0, 0], ANGLE(i)));
solid("stand", "things", 76, 56, 36, 50, 1, 1, 4, M.stand);
solid("cherry", "things", 56, 72, 22, 62, 1, 1, 3, M.cherry);
solid("sundae", "back", 200, 320, 100, 308, 1, 1, 2.5, M.sundae);
solid("sign", "things", 106, 62, 53, 58, 1, 1, 3.5, M.sign);
// Paler than the things that matter, so that nobody takes it for one of them.
const AIR = [[0.72, 0.87, 0.66], [0.78, 0.55, 0.72], [0.95, 0.78, 0.55], [0.86, 0.93, 1], [0.22, 0.18, 0.4]];
add("decor", "back", 76, 84, 38, 78, 15, 8, 3, (i) => {
  const picture = render(M.DECOR[i](), { width: 76, height: 84, anchor: [38, 78], density: 3, samples: 2 }), air = AIR[Math.floor(i / 3)], much = i === 12 || i === 14 ? 0.12 : 0.36;
  picture.bytes.forEach((v, k) => { if (k % 4 < 3) picture.bytes[k] = v + (air[k % 4] * 255 - v) * much; });
  return picture;
});
solid("item", "screen", 42, 42, 21, 21, 6, 6, 4, (i) => M.ICONS[i]());

flat("glow", "food", 16, 200, 1, 1, 1, (i, d) => F.glow(d), { recolor: true });
flat("sun", "back", 90, 90, 2, 2, 3, (i, d) => F.sun(i === 1, d));
flat("stars", "back", 320, 240, 1, 1, 2, (i, d) => F.stars(d), { tile: [320, 240] });
flat("haze", "back", 150, 50, 3, 3, 2, F.haze);
flat("far", "hills", 480, 170, 5, 2, 2, (i, d) => F.hills(i, false, d));
flat("near", "hills", 480, 170, 5, 2, 2, (i, d) => F.hills(i, true, d));
flat("ground", "back", 240, 70, 5, 2, 3, F.ground);
for (const [name, w, h, density] of [["puff", 40, 40, 3], ["splat", 64, 64, 3], ["boom", 100, 100, 2.5], ["steam", 44, 160, 2]]) flat(name, "things", w, h, 6, 6, density, F[name]);
flat("streak", "things", 60, 4, 1, 1, 3, (i, d) => F.streak(d));
flat("crumb", "things", 8, 8, 4, 4, 6, F.crumbs);
flat("shadow", "things", 40, 10, 1, 1, 3, (i, d) => F.shadow(d));
flat("shell", "things", 40, 40, 1, 1, 4, (i, d) => F.shell(d));
flat("aim", "things", 24, 20, 1, 1, 4, (i, d) => F.aim(d));
flat("title", "screen", 236, 100, 1, 1, 4, (i, d) => F.title(d));
flat("track", "screen", 260, 12, 1, 1, 4, (i, d) => F.track(d));
flat("pill", "screen", 120, 24, 1, 1, 4, (i, d) => F.pill(d));
flat("veil", "screen", 16, 16, 1, 1, 1, (i, d) => F.veil(d));
flat("board", "screen", 296, 268, 1, 1, 3, (i, d) => F.plate(296, 268, 16, ["#e9c998", "#f8e6c4"], "#7a4326", d));
flat("card", "screen", 280, 38, 3, 1, 4, (i, d) => F.plate(280, 38, 9, [["#f3dcb4", "#fff6e2"], ["#e2cfae", "#eadbc0"], ["#f7b733", "#ffe08a"]][i], ["#c08a4e", "#c9b087", "#a3541c"][i], d));
flat("go", "screen", 148, 76, 2, 2, 4, (i, d) => F.plate(148, 76, 20, i ? ["#e0452f", "#ff8a4f"] : ["#d8324a", "#ff6a72"], "#6e1626", d));
flat("result", "screen", 148, 128, 1, 1, 3, (i, d) => F.plate(148, 128, 14, ["#5a2f4a", "#7a4264"], "#2f1a2c", d));
flat("pip", "screen", 10, 10, 2, 2, 6, F.pips);
flat("meter", "screen", 26, 124, 1, 1, 4, (i, d) => F.meter(d));
flat("pointer", "screen", 22, 14, 1, 1, 4, (i, d) => F.pointer(d));
flat("hand", "screen", 34, 40, 1, 1, 4, (i, d) => F.hand(d));

const SHEETS = ["food", "things", "back", "hills", "screen"];
if (!isMainThread) {
  parentPort.on("message", ({ sprite, frame, sheet }) => {
    parentPort.postMessage(sheet ? png(sheet.width, sheet.height, Buffer.from(sheet.picture)) : { sprite, frame, picture: sprites[sprite].draw(frame) });
  });
} else {
  const start = Date.now(), words = process.argv.slice(2), looking = words.includes("--look") ? words.splice(words.indexOf("--look"), 2)[1] : undefined;
  const only = words[0]?.split(",");
  mkdirSync(CACHE, { recursive: true });
  const file = (s) => `${CACHE}/${s.name}.raw`, chosen = looking ? sprites.filter((s) => only.includes(s.name)) : sprites, jobs = [];
  for (const s of chosen) {
    s.drawn = [];
    s.w = Math.round(s.width * s.density); s.h = Math.round(s.height * s.density);
    const size = s.w * s.h * 4;
    if (only && !only.includes(s.name) && existsSync(file(s))) {
      const data = readFileSync(file(s));
      if (data.length === size * s.frames) { for (let i = 0; i < s.frames; i++) s.drawn.push(data.subarray(i * size, (i + 1) * size)); continue; }
    }
    s.fresh = true;
    for (let frame = 0; frame < s.frames; frame++) jobs.push({ sprite: sprites.indexOf(s), frame, size });
  }
  jobs.sort((a, b) => b.size - a.size);
  await Promise.all(Array.from({ length: Math.min(Number(process.env.THREADS ?? 4), jobs.length) }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const next = () => { if (jobs.length) worker.postMessage(jobs.shift()); else { worker.terminate(); done(); } };
    worker.on("message", ({ sprite, frame, picture }) => { sprites[sprite].drawn[frame] = Buffer.from(picture.bytes); next(); });
    worker.on("error", fail);
    next();
  })));
  for (const s of chosen) if (s.fresh) writeFileSync(file(s), Buffer.concat(s.drawn));

  // One image for each sheet. Low sprites share a row.
  const GAP = 2, places = {};
  function layOut(own, wide) {
    const all = own.map((s) => ({ s, w: s.w * s.columns, h: s.h * Math.ceil(s.frames / s.columns) })).sort((a, b) => b.h - a.h || b.w - a.w), rows = [];
    wide = Math.max(wide, ...all.map((o) => o.w));
    let height = 0;
    for (const o of all) {
      let row = rows.find((r) => r.x + o.w <= wide && r.h >= o.h);
      if (!row) { row = { x: 0, y: height, h: o.h }; rows.push(row); height += o.h + GAP; }
      places[o.s.name] = [row.x, row.y];
      row.x += o.w + GAP;
    }
    const width = Math.max(...rows.map((r) => r.x)) - GAP, picture = Buffer.alloc(width * height * 4);
    for (const s of own) s.drawn.forEach((bytes, i) => {
      const x = places[s.name][0] + (i % s.columns) * s.w, y = places[s.name][1] + Math.floor(i / s.columns) * s.h;
      for (let k = 0; k < s.h; k++) bytes.copy(picture, ((y + k) * width + x) * 4, k * s.w * 4, (k + 1) * s.w * 4);
    });
    return { width, height, picture };
  }
  if (looking) {
    const sheet = layOut(chosen, 1600);
    for (let i = 0; i < sheet.picture.length; i += 4) { const a = sheet.picture[i + 3] / 255; for (let k = 0; k < 3; k++) sheet.picture[i + k] = sheet.picture[i + k] * a + [122, 170, 190][k] * (1 - a); sheet.picture[i + 3] = 255; }
    writeFileSync(looking, png(sheet.width, sheet.height, sheet.picture));
  } else {
    await Promise.all(SHEETS.map((name) => new Promise((done, fail) => {
      const own = sprites.filter((s) => s.sheet === name), sheet = layOut(own, 2300), out = `${root}games/pudding/${name}.png`;
      if (!own.some((s) => s.fresh) && existsSync(out)) return done(); // nothing new in it
      const worker = new Worker(fileURLToPath(import.meta.url));
      worker.on("error", fail);
      worker.on("message", (data) => { writeFileSync(out, data); console.log(`${name}.png: ${sheet.width} by ${sheet.height}, ${Math.round(data.length / 1024)} KB`); worker.terminate(); done(); });
      worker.postMessage({ sheet });
    })));
    const lines = sprites.map((s) => `    "${s.name}": { "image": "${s.sheet}.png", "at": [${places[s.name]}], "size": [${s.w}, ${s.h}]${s.frames > 1 ? `, "frames": ${s.frames}, "columns": ${s.columns}` : ""}${s.recolor ? ', "recolor": true' : ""}${s.tile ? `, "tile": [${s.tile}]` : ""} }`);
    writeFileSync(`${root}games/pudding/game.json`, `{\n  "name": "Second Helping",\n  "size": [480, 320],\n  "background": "#7fc4e8",\n  "font": "sans",\n  "sprites": {\n${lines.join(",\n")}\n  },\n  "entities": {}\n}\n`);
    writeFileSync(`${root}games/pudding/art.lua`, `-- Written by experiments/pudding/look/make.mjs: the size of each picture in the game, and where in\n-- it the point is that stands on its place.\nreturn {\n${sprites.map((s) => `  ${s.name} = { w = ${s.width}, h = ${s.height}, x = ${s.x}, y = ${s.y} },`).join("\n")}\n}\n`);
  }
  console.log(`${chosen.length} sprites, ${Math.round((Date.now() - start) / 1000)} s`);
}
