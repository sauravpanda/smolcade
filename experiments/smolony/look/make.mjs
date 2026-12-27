// Draws all pictures of Smolony and packs them. No picture comes from anywhere else.
//
//     node experiments/smolony/look/make.mjs                       # everything
//     node experiments/smolony/look/make.mjs town,oak1 look.png    # only these, on green
//
// THREADS=8 sets how many threads draw. CACHE=<folder> keeps what was drawn, and KEEP=1 uses
// it again without drawing. DRAFT=1 draws faster and rougher.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMainThread, parentPort, Worker } from "node:worker_threads";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { png } from "./png.mjs";
import { sprites } from "./sprites.mjs";

const THREADS = Number(process.env.THREADS ?? 8), { CACHE, KEEP } = process.env;
const jobs = sprites.flatMap((s, sprite) => Array.from({ length: s.frames }, (_, frame) => ({ sprite, frame })));

if (!isMainThread) {
  parentPort.on("message", (job) => parentPort.postMessage({ job, picture: sprites[jobs[job].sprite].draw(jobs[job].frame) }));
} else {
  const start = Date.now(), only = process.argv[2]?.split(",");
  const chosen = sprites.filter((s) => !only || only.some((name) => (name.endsWith("*") ? s.name.startsWith(name.slice(0, -1)) : s.name === name)));
  const kept = (s) => `${CACHE}/${s.name}.raw`;
  if (CACHE) mkdirSync(CACHE, { recursive: true });
  for (const s of chosen) s.drawn = [];
  if (KEEP) for (const s of chosen) if (existsSync(kept(s))) {
    const data = inflateRawSync(readFileSync(kept(s))), w = data.readUInt32LE(0), h = data.readUInt32LE(4), n = w * h;
    if (data.length !== 8 + s.frames * n * 5) continue;
    for (let i = 0; i < s.frames; i++) s.drawn.push({ width: w, height: h, bytes: data.subarray(8 + i * n * 5, 8 + i * n * 5 + n * 4), mask: data.subarray(8 + i * n * 5 + n * 4, 8 + (i + 1) * n * 5) });
  }
  const wanted = jobs.map((_, i) => i).filter((i) => { const s = sprites[jobs[i].sprite]; return chosen.includes(s) && !s.drawn[jobs[i].frame]; });
  const fresh = chosen.filter((s) => !s.drawn.length);
  // The largest first, so that no thread is left with one at the end.
  const area = (i) => sprites[jobs[i].sprite].width * sprites[jobs[i].sprite].height;
  wanted.sort((a, b) => area(b) - area(a) || a - b);
  await Promise.all(Array.from({ length: Math.min(THREADS, wanted.length) }, () => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url));
    const next = () => { if (wanted.length) worker.postMessage(wanted.shift()); else { worker.terminate(); done(); } };
    worker.on("message", ({ job, picture }) => { sprites[jobs[job].sprite].drawn[jobs[job].frame] = picture; next(); });
    worker.on("error", fail);
    next();
  })));
  if (CACHE) for (const s of fresh) {
    const head = Buffer.alloc(8), [first] = s.drawn, none = new Uint8Array(first.width * first.height);
    head.writeUInt32LE(first.width, 0); head.writeUInt32LE(first.height, 4);
    writeFileSync(kept(s), deflateRawSync(Buffer.concat([head, ...s.drawn.flatMap((p) => [p.bytes, p.mask ?? none])]), { level: 1 }));
  }

  // Each block is a grid of frames, cut to what is not empty. People have a block for each direction.
  const blocks = chosen.flatMap((s) => {
    const columns = Math.min(s.columns ?? s.frames, s.frames);
    const parts = s.rows ? Array.from({ length: s.frames / columns }, (_, row) => ({ name: `${s.name}_${row}`, from: row * columns, frames: columns })) : [{ name: s.name, from: 0, frames: s.frames }];
    return parts.map(({ name, from, frames }) => {
      const drawn = s.drawn.slice(from, from + frames), { width: w, height: h } = drawn[0];
      let [left, top, right, bottom] = s.anchor ? [w, h, 0, 0] : [0, 0, w, h];
      if (s.anchor) {
        for (const { bytes } of drawn) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (bytes[(y * w + x) * 4 + 3] > 5) { left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1); }
        if (left === 0 || top === 0 || right === w || bottom === h) console.log(`${name} reaches the edge of its picture: ${left} ${top} ${w - right} ${h - bottom}`);
      }
      const W = right - left, H = bottom - top;
      const cut = drawn.map((p) => {
        const bytes = new Uint8Array(W * H * 4), mask = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) {
          bytes.set(p.bytes.subarray(((y + top) * w + left) * 4, ((y + top) * w + right) * 4), y * W * 4);
          if (p.mask) mask.set(p.mask.subarray((y + top) * w + left, (y + top) * w + right), y * W);
        }
        return { bytes, mask };
      });
      return { s, name, frames, columns: Math.min(columns, frames), w: W, h: H, pictures: cut, tinted: cut.some((p) => p.mask.some((v) => v)), anchor: s.anchor ? [s.anchor[0] - left / s.density, s.anchor[1] - top / s.density - (s.lift ?? 0)] : [w / s.density / 2, h / s.density / 2] };
    });
  });
  const pixels = blocks.reduce((sum, b) => sum + b.w * b.h * b.frames, 0);
  console.log(`${blocks.length} blocks, ${blocks.reduce((n, b) => n + b.frames, 0)} frames, ${(pixels / 1e6).toFixed(2)} million pixels, drawn in ${Math.round((Date.now() - start) / 1000)} s`);

  if (only) preview(blocks, process.argv[3]);
  else (await import("./pack.mjs")).pack(blocks);
}

// All blocks below each other on green, those with a color of the colony in both.
function preview(blocks, file) {
  const TEAMS = { blue: [0x3b, 0x79, 0xf8], red: [0xf0, 0x40, 0x26] };
  const copies = blocks.flatMap((b) => (b.tinted && process.env.TEAM !== "one" ? ["blue", "red"] : ["blue"]).map((team) => ({ b, color: TEAMS[team].map((v) => v / 255), w: b.w * b.columns, h: b.h * Math.ceil(b.frames / b.columns) })));
  const wide = Math.max(1600, ...copies.map((c) => c.w));
  let x = 0, y = 0, high = 0;
  for (const c of copies) { if (x + c.w > wide) { x = 0; y += high; high = 0; } c.x = x; c.y = y; x += c.w; high = Math.max(high, c.h); }
  const H = y + high, image = Buffer.alloc(wide * H * 4);
  for (let i = 0; i < wide * H; i++) image.set([104, 128, 58, 255], i * 4);
  for (const { b, color, x, y } of copies) b.pictures.forEach(({ bytes, mask }, f) => {
    for (let v = 0; v < b.h; v++) for (let u = 0; u < b.w; u++) {
      const at = v * b.w + u, a = bytes[at * 4 + 3] / 255, to = ((y + Math.floor(f / b.columns) * b.h + v) * wide + x + (f % b.columns) * b.w + u) * 4, m = mask[at] / 255;
      for (let k = 0; k < 3; k++) image[to + k] = image[to + k] * (1 - a) + bytes[at * 4 + k] * (1 - m + m * color[k]) * a;
    }
  });
  writeFileSync(file, png(wide, H, image));
}
