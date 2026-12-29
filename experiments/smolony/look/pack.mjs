// Puts the drawn pictures into images, and lists them in game.json and art.lua.
//
// Parts in the color of a colony are stored as shades of magenta, and their sprite says
// `recolor`. The engine takes `min(red, blue) - green` as the amount, and puts that much of the
// entity's color in its place.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { png } from "./png.mjs";
import { foot, marks } from "./sprites.mjs";

const folder = fileURLToPath(new URL(".", import.meta.url));
// What is colored has images of its own, so that the player need not keep the others twice.
const FILES = ["settlers.png", "soldiers.png", "guns.png", "buildings.png", "land.png", "screen.png"];
const imageOf = ({ s, tinted }) => (s.group === "people" ? (s.name.startsWith("settler") ? "settlers.png" : s.name.startsWith("gun") ? "guns.png" : "soldiers.png") : tinted ? "buildings.png" : s.group === "screen" ? "screen.png" : "land.png");

function encode({ bytes, mask }, tinted) {
  const out = Buffer.from(bytes);
  for (let i = 0; i < mask.length; i++) {
    const at = i * 4;
    if (out[at + 3] < 3) { out.fill(0, at, at + 4); continue; }
    // Shadows are smooth, so a few steps of darkness less do not show, but make the file smaller.
    if (out[at + 3] < 250) out[at + 3] = Math.round(out[at + 3] / 5) * 5;
    if (!tinted) continue;
    const m = mask[i] / 255, [r, g, b] = out.subarray(at, at + 3), light = (r + g + b) / 3;
    // Magenta cannot be mixed with yellow or skin: a pink rim would stay. So the pixels where cloth
    // meets something else have no color of their own, only its light. With very little cloth they
    // keep their color instead.
    if (m > 0.2) { out[at] = out[at + 2] = light; out[at + 1] = light * (1 - m); }
    else out[at + 1] = Math.max(g, Math.min(r, b)); // no other thing may be magenta
  }
  return out;
}

// Places blocks, the largest first, each where it reaches least far down. `free` are the largest
// empty places left. A block may also be folded into more rows. Returns the height.
function place(blocks, wide) {
  let free = [{ x: 0, y: 0, w: wide + 2, h: 1e6 }], height = 0;
  for (const b of blocks) {
    let best = null;
    for (let columns = b.frames; columns >= 1; columns--) {
      const rows = Math.ceil(b.frames / columns);
      if (rows * columns - b.frames > (b.frames > 5 ? 1 : 0)) continue; // no empty frames
      const w = columns * b.w + 2, h = rows * b.h + 2;
      for (const f of free) {
        if (w > f.w || h > f.h) continue;
        // Little room left beside it is good, and so is staying high up.
        const cost = Math.max(f.y + h, height) * 8 + Math.min(f.w - w, f.h - h) + f.y * 0.5;
        if (!best || cost < best.cost) best = { cost, x: f.x, y: f.y, w, h, columns };
      }
    }
    if (!best) return Infinity;
    b.at = [best.x, best.y]; b.columns = best.columns; height = Math.max(height, best.y + best.h);
    const cut = free.flatMap((f) => {
      const { x, y, w, h } = best;
      if (x >= f.x + f.w || x + w <= f.x || y >= f.y + f.h || y + h <= f.y) return [f];
      return [{ ...f, w: x - f.x }, { ...f, x: x + w, w: f.x + f.w - x - w }, { ...f, h: y - f.y }, { ...f, y: y + h, h: f.y + f.h - y - h }].filter((p) => p.w > 8 && p.h > 8);
    });
    free = cut.filter((p, i) => !cut.some((q, k) => k !== i && q.x <= p.x && q.y <= p.y && q.x + q.w >= p.x + p.w && q.y + q.h >= p.y + p.h && (k < i || q.w * q.h > p.w * p.h)));
  }
  return height - 2;
}
const ORDERS = [(b) => b.w * b.h * b.frames, (b) => b.h, (b) => Math.max(b.w, b.h), (b) => b.h * 4 + b.w, (b) => b.w * b.frames];
// Tries widths and orders, and keeps the smallest image.
function arrange(blocks) {
  let best = null;
  const plan = (order, width) => { blocks.sort((a, b) => order(b) - order(a) || (a.name < b.name ? -1 : 1)); return place(blocks, width); };
  for (const order of ORDERS) for (let width = 1024; width <= 4096; width += 128) {
    const height = plan(order, width);
    if (height <= 4096 && (!best || width * height < best.area)) best = { area: width * height, order, width, height };
  }
  plan(best.order, best.width);
  return best;
}

export function pack(blocks) {
  let pixels = 0, megabytes = 0;
  for (const file of FILES) {
    const own = blocks.filter((b) => imageOf(b) === file), { width, height } = arrange(own), image = Buffer.alloc(width * height * 4);
    for (const b of own) b.pictures.forEach((picture, i) => {
      const bytes = encode(picture, b.tinted), left = b.at[0] + (i % b.columns) * b.w, top = b.at[1] + Math.floor(i / b.columns) * b.h;
      for (let y = 0; y < b.h; y++) bytes.copy(image, ((top + y) * width + left) * 4, y * b.w * 4, (y + 1) * b.w * 4);
    });
    const data = png(width, height, image), used = own.reduce((sum, b) => sum + b.w * b.h * b.frames, 0);
    writeFileSync(folder + file, data);
    pixels += width * height; megabytes += data.length / 1e6;
    console.log(`${file}: ${width} by ${height}, ${own.length} sprites, ${Math.round((100 * used) / width / height)}% used, ${(data.length / 1e6).toFixed(1)} MB`);
  }
  console.log(`Together ${(pixels / 1e6).toFixed(1)} million pixels, ${((pixels * 4) / 1e6).toFixed(0)} MB in memory, ${megabytes.toFixed(1)} MB to load`);

  blocks.sort((a, b) => (a.name < b.name ? -1 : 1));
  const list = blocks.map((b) => {
    const entry = { image: imageOf(b), at: b.at, size: [b.w, b.h] };
    if (b.frames > 1) entry.frames = b.frames;
    if (b.columns < b.frames) entry.columns = b.columns;
    if (b.s.tile) entry.tile = b.s.tile;
    if (b.tinted) entry.recolor = true;
    return `    ${JSON.stringify(b.name)}: ${JSON.stringify(entry)}`;
  });
  const { sprites: _, image: __, entities, ...rest } = JSON.parse(readFileSync(`${folder}game.json`, "utf8"));
  const lines = Object.entries(rest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  writeFileSync(`${folder}game.json`, `{\n${lines.join("\n")}\n  "sprites": {\n${list.join(",\n")}\n  },\n  "entities": ${JSON.stringify(entities)}\n}\n`);

  const number = (v) => String(Number(v.toFixed(2)));
  const lua = blocks.map((b) => {
    const more = [];
    if (b.frames > 1) more.push(`frames = ${b.frames}`);
    if (b.s.plan || b.s.foot) more.push(`foot = { ${foot(b.s).map(number).join(", ")} }`);
    if (b.s.plan) for (const [name, points] of marks(b.s)) more.push(`${name} = { ${points.map((p) => `{ ${p.map(number).join(", ")} }`).join(", ")} }`);
    return `  ${b.name} = { ${[`w = ${number(b.w / b.s.density)}`, `h = ${number(b.h / b.s.density)}`, `x = ${number(b.anchor[0])}`, `y = ${number(b.anchor[1])}`, ...more].join(", ")} },`;
  });
  writeFileSync(`${folder}art.lua`, `-- Written by make.mjs. For each sprite: its size in the world, and which point of it stands on the
-- ground. From that point, \`foot\` is the part of the screen that the thing stands on (left, top,
-- right, bottom), and the other lists are places for smoke, fire, flags and sails.
return {
${lua.join("\n")}
}
`);
}
