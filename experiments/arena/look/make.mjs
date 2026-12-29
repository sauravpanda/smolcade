// Draws all pictures of Kettle Clash, and writes them with their list into games/arena.
//
//     node experiments/arena/look/make.mjs                    # everything
//     node experiments/arena/look/make.mjs 'kettle_*' out.png # only these, in both colors, to look at
//
// THREADS=6 sets how many threads draw.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { png } from "../../smolony/look/png.mjs";
import { sprites } from "./models.mjs";

if (!isMainThread) {
  parentPort.on("message", ([s, frame]) => parentPort.postMessage([s, frame, sprites[s].draw(frame)]));
} else {
  const only = process.argv[2];
  const chosen = sprites.filter(({ name }) => !only || only.split(",").some((o) => (o.endsWith("*") ? name.startsWith(o.slice(0, -1)) : name === o)));
  const jobs = chosen.flatMap((s) => Array.from({ length: s.frames }, (_, frame) => [sprites.indexOf(s), frame]));
  for (const s of chosen) s.drawn = [];
  jobs.sort((a, b) => sprites[b[0]].width * sprites[b[0]].height - sprites[a[0]].width * sprites[a[0]].height);
  await Promise.all(Array.from({ length: Math.min(Number(process.env.THREADS ?? 4), jobs.length) }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const next = () => { if (jobs.length) worker.postMessage(jobs.shift()); else { worker.terminate(); done(); } };
    worker.on("message", ([s, frame, picture]) => { sprites[s].drawn[frame] = picture; next(); });
    worker.on("error", fail);
    next();
  })));

  // What takes the color of a side is stored as magenta, see GAMES.md.
  const encode = ({ bytes, mask }) => {
    const out = Buffer.from(bytes);
    for (let i = 0; mask && i < mask.length; i++) {
      const at = i * 4, m = mask[i] / 255, [r, g, b] = out.subarray(at, at + 3), light = (r + g + b) / 3;
      if (m > 0.2) { out[at] = out[at + 2] = light; out[at + 1] = light * (1 - m); }
      else out[at + 1] = Math.max(g, Math.min(r, b));
    }
    return out;
  };
  const tinted = (s) => s.drawn.some((p) => p.mask?.some((v) => v));
  const blocks = chosen.map((s) => {
    const { width: w, height: h } = s.drawn[0], columns = Math.min(s.columns ?? s.frames, s.frames);
    return { s, w, h, columns, wide: w * columns, high: h * Math.ceil(s.frames / columns), pictures: s.drawn.map(encode), recolor: tinted(s) };
  });
  const files = only ? [["look", blocks]] : [["kettles.png", blocks.filter((b) => b.recolor)], ["kitchen.png", blocks.filter((b) => !b.recolor)]];
  for (const [file, own] of files) {
    own.sort((a, b) => b.high - a.high);
    const wide = Math.max(only ? 2048 : 3660, ...own.map((b) => b.wide));
    let x = 0, y = 0, row = 0;
    for (const b of own) {
      if (x + b.wide > wide) { x = 0; y += row + 2; row = 0; }
      b.at = [x, y]; x += b.wide + 2; row = Math.max(row, b.high);
    }
    const high = y + row, image = Buffer.alloc(wide * high * 4);
    for (const b of own) b.pictures.forEach((bytes, f) => {
      const left = b.at[0] + (f % b.columns) * b.w, top = b.at[1] + Math.floor(f / b.columns) * b.h;
      for (let v = 0; v < b.h; v++) bytes.copy(image, ((top + v) * wide + left) * 4, v * b.w * 4, (v + 1) * b.w * 4);
    });
    if (only) {
      const team = process.env.COLOR === "blue" ? [0.16, 0.62, 0.86] : [0.95, 0.5, 0.13], ground = [200, 190, 165];
      for (let i = 0; i < wide * high; i++) {
        const at = i * 4, a = image[at + 3] / 255, m = Math.max(0, Math.min(image[at], image[at + 2]) - image[at + 1]);
        for (let k = 0; k < 3; k++) image[at + k] = (image[at + k] + m * (team[k] - (k === 1 ? 0 : 1))) * a + ground[k] * (1 - a);
        image[at + 3] = 255;
      }
      writeFileSync(process.argv[3], png(wide, high, image));
    } else {
      const data = png(wide, high, image);
      writeFileSync(fileURLToPath(new URL(`../../../games/arena/${file}`, import.meta.url)), data);
      for (const b of own) b.file = file;
      console.log(`${file}: ${wide} by ${high}, ${(data.length / 1e6).toFixed(1)} MB`);
    }
  }
  if (!only) {
    const path = fileURLToPath(new URL("../../../games/arena/game.json", import.meta.url));
    const game = JSON.parse(readFileSync(path, "utf8"));
    const line = (b) => {
      const entry = { image: b.file, at: b.at, size: [b.w, b.h] };
      if (b.s.frames > 1) entry.frames = b.s.frames;
      if (b.columns < b.s.frames) entry.columns = b.columns;
      if (b.s.tile) entry.tile = b.s.tile;
      if (b.recolor) entry.recolor = true;
      return `    ${JSON.stringify(b.s.name)}: ${JSON.stringify(entry)}`;
    };
    const { name, size, background, font, entities } = game;
    writeFileSync(path, `{\n  "name": ${JSON.stringify(name)},\n  "size": ${JSON.stringify(size)},\n  "background": "${background}",\n  "font": "${font}",\n  "sprites": {\n${blocks.toSorted((a, b) => (a.s.name < b.s.name ? -1 : 1)).map(line).join(",\n")}\n  },\n  "entities": ${JSON.stringify(entities)}\n}\n`);
  }
}
