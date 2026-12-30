// Draws all pictures of Underknock and writes them, their list (game.json) and their sizes (art.lua)
// into games/underknock. No picture comes from anywhere else.
//
//     node experiments/underknock/look/make.mjs                 # everything
//     node experiments/underknock/look/make.mjs pod,find        # draws these again, the rest from the cache
//     node experiments/underknock/look/make.mjs pod --look x.png  # only these, on grey, to look at
//
// THREADS=4 sets how many threads draw. The cache is in target/underknock-look.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { png } from "../../smolony/look/png.mjs";
import { SHAPES, shapeOf } from "./earth.mjs";
import { SQUARE } from "./flat.mjs";
import { sprites } from "./models.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url)), CACHE = `${root}target/underknock-look`;
const words = process.argv.slice(2), look = words.includes("--look") ? words.splice(words.indexOf("--look"), 2)[1] : null, only = words[0]?.split(",");

if (!isMainThread) {
  parentPort.on("message", ({ sprite, frames, sheet }) => {
    if (sheet) return parentPort.postMessage(png(sheet.width, sheet.height, Buffer.from(sheet.picture)));
    parentPort.postMessage({ sprite, frames, pictures: frames.map((f) => sprites[sprite].draw(f)) });
  });
} else {
  const start = Date.now(), jobs = [];
  mkdirSync(CACHE, { recursive: true });
  const chosen = look ? sprites.filter((s) => only.includes(s.name)) : sprites;
  const cached = (s) => `${CACHE}/${s.name}.raw`;
  // What takes the color of a digger is stored as magenta, see GAMES.md.
  const encode = ({ bytes, mask, magenta }, recolor) => {
    const out = Buffer.from(bytes);
    if (!recolor || magenta) return out;
    for (let i = 0; i < mask.length; i++) {
      const at = i * 4, m = mask[i] / 255, [r, g, b] = out.subarray(at, at + 3), light = (r + g + b) / 3;
      if (m === 1 && g === 0) continue; // magenta already
      if (m > 0.2) { out[at] = out[at + 2] = light; out[at + 1] = light * (1 - m); } else out[at + 1] = Math.max(g, Math.min(r, b));
    }
    return out;
  };
  for (const s of chosen) {
    s.w = Math.round(s.width * s.density); s.h = Math.round(s.height * s.density);
    const size = s.w * s.h * 4;
    if (!look && only && !only.includes(s.name) && existsSync(cached(s))) {
      const data = readFileSync(cached(s));
      if (data.length === size * s.frames + 1) { s.recolor = data[0] === 1; s.drawn = Array.from({ length: s.frames }, (_, i) => data.subarray(1 + i * size, 1 + (i + 1) * size)); continue; }
    }
    s.fresh = true; s.drawn = [];
    const step = Math.ceil(s.frames / 64);
    for (let f = 0; f < s.frames; f += step) jobs.push({ sprite: sprites.indexOf(s), frames: Array.from({ length: Math.min(step, s.frames - f) }, (_, i) => f + i), cost: size * step });
  }
  jobs.sort((a, b) => b.cost - a.cost);
  await Promise.all(Array.from({ length: Math.min(Number(process.env.THREADS ?? 4), jobs.length) }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const next = () => { if (jobs.length) worker.postMessage(jobs.shift()); else { worker.terminate(); done(); } };
    worker.on("message", ({ sprite, frames, pictures }) => { frames.forEach((f, i) => { sprites[sprite].drawn[f] = pictures[i]; }); next(); });
    worker.on("error", fail);
    next();
  })));
  for (const s of chosen) if (s.fresh) {
    s.recolor = s.drawn.some((p) => p.magenta || p.mask?.some((v) => v));
    s.drawn = s.drawn.map((p) => encode(p, s.recolor));
    if (!look) writeFileSync(cached(s), Buffer.concat([Buffer.from([s.recolor ? 1 : 0]), ...s.drawn]));
  }

  // One image for each file, with its sprites in rows, the highest first.
  const places = {}, encoding = [], files = look ? ["look"] : [...new Set(sprites.map((s) => s.file))];
  for (const file of files) {
    const own = chosen.filter((s) => look || s.file === file).map((s) => ({ s, w: s.w * s.columns, h: s.h * Math.ceil(s.frames / s.columns) })).sort((a, b) => b.h - a.h || b.w - a.w);
    const wide = Math.max(look ? 1200 : 2600, ...own.map((o) => o.w)), rows = [];
    let height = 0;
    for (const o of own) {
      let row = rows.find((r) => r.x + o.w <= wide && r.h >= o.h);
      if (!row) { row = { x: 0, y: height, h: o.h }; rows.push(row); height += o.h + 2; }
      places[o.s.name] = [row.x, row.y];
      row.x += o.w + 2;
    }
    const width = Math.max(...rows.map((r) => r.x)) - 2, out = look ?? `${root}games/underknock/${file}.png`;
    if (width > 4096 || height > 4096) throw new Error(`${file} is ${width} by ${height}, too large for some phones`);
    if (!own.some(({ s }) => s.fresh) && existsSync(out)) continue;
    const picture = Buffer.alloc(width * height * 4);
    for (const { s } of own) s.drawn.forEach((bytes, i) => {
      const x = places[s.name][0] + (i % s.columns) * s.w, y = places[s.name][1] + Math.floor(i / s.columns) * s.h;
      for (let k = 0; k < s.h; k++) bytes.copy(picture, ((y + k) * width + x) * 4, k * s.w * 4, (k + 1) * s.w * 4);
    });
    if (look) for (let i = 0; i < width * height; i++) {
      const at = i * 4, a = picture[at + 3] / 255, m = Math.max(0, Math.min(picture[at], picture[at + 2]) - picture[at + 1]), dye = [1, 0.62, 0.11];
      const tint = own.find(({ s }) => { const [x, y] = places[s.name]; const u = i % width, v = Math.floor(i / width); return s.recolor && u >= x && v >= y && u < x + s.w * s.columns && v < y + s.h * Math.ceil(s.frames / s.columns); });
      for (let k = 0; k < 3; k++) picture[at + k] = (picture[at + k] + (tint ? m * (dye[k] - (k === 1 ? 0 : 1)) : 0)) * a + 96 * (1 - a);
      picture[at + 3] = 255;
    }
    encoding.push(new Promise((done, fail) => {
      const worker = new Worker(fileURLToPath(import.meta.url));
      worker.on("error", fail);
      worker.on("message", (data) => { writeFileSync(out, data); console.log(`${file}.png: ${width} by ${height}, ${Math.round(data.length / 1024)} KB`); worker.terminate(); done(); });
      worker.postMessage({ sheet: { width, height, picture } });
    }));
  }
  await Promise.all(encoding);
  if (!look) {
    const lines = sprites.map((s) => `    "${s.name}": { "image": "${s.file}.png", "at": [${places[s.name]}], "size": [${s.w}, ${s.h}]${s.frames > 1 ? `, "frames": ${s.frames}, "columns": ${s.columns}` : ""}${s.recolor ? ', "recolor": true' : ""} }`);
    writeFileSync(`${root}games/underknock/game.json`, `{\n  "name": "Underknock",\n  "size": [360, 480],\n  "background": "#07050b",\n  "font": "sans",\n  "sprites": {\n${lines.join(",\n")}\n  },\n  "entities": {}\n}\n`);
    // Which picture of a rim belongs to which neighbours. 47 pictures are enough for all 256.
    const rims = Array.from({ length: 256 }, (_, i) => SHAPES.indexOf(shapeOf(i)));
    writeFileSync(`${root}games/underknock/art.lua`, `-- Written by experiments/underknock/look/make.mjs: the size of each picture in the game, and where in\n-- it the place is that it stands on.\nreturn {\n${sprites.map((s) => `  ${s.name} = { w = ${s.width}, h = ${s.height}, x = ${s.x}, y = ${s.y} },`).join("\n")}\n  LEVELS = ${Math.round(sprites.find((s) => s.name === "dark").frames ** 0.25)},\n  DARK = ${SQUARE}, -- the side of a square of darkness\n  RIMS = { ${rims.join(", ").replace(/((?:\d+, ){32})/g, "$1\n    ")} },\n}\n`);
  }
  console.log(`${chosen.length} sprites, ${Math.round((Date.now() - start) / 1000)} s`);
}
