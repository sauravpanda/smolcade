// Materials: each sets the color of a point (`p` and the normal `n` in the shape's own space,
// `w` in the world) and returns how much it shines. Below 0 it glows and takes no light.
// `relief` says how far the surface stands out at a point, up to `deep`.
import { dye, hash, noise } from "./render.mjs";

const hex = (text) => [1, 3, 5].map((i) => (parseInt(text.slice(i, i + 2), 16) / 255) ** 2);
const put = (out, c, k = 1) => { out[0] = c[0] * k; out[1] = c[1] * k; out[2] = c[2] * k; };
const mix = (out, c, t) => { for (let i = 0; i < 3; i++) out[i] += (c[i] - out[i]) * t; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rough = (w, f = 1.3, much = 0.36) => 1 - much / 2 + much * noise(w[0] * f, w[1] * f, w[2] * f);
const carved = (deep, relief, color) => Object.assign(color, { deep, relief });

const MOSS = hex("#5d6a34"), SOOT = hex("#2a251f"), MUD = hex("#5a452c");
// Walls get darker towards the ground.
const grime = (out, w, high = 4) => mix(out, MUD, 0.5 * (1 - smooth(0, high, w[2] + 2.4 * noise(w[0] * 0.5, w[1] * 0.5, 3))));

// What has the color of the colony is grey here. The game multiplies it with that color.
const TEAM = [0.62, 0.62, 0.62], TRIM = hex("#f1e6c4");
const team = (out, k = 1, much = 1) => { put(out, TEAM, k); dye.much = much; };
const over = (out, c, t = 1) => { mix(out, c, t); dye.much *= 1 - t; }; // something else on top

export const plain = (color, gloss = 0, much = 0.3) => { const c = hex(color); return (out, p, n, w) => { put(out, c, rough(p, 1.3, much)); return gloss; }; };
export const cloth = (out, p, n, w) => { team(out, rough(p, 0.9, 0.35)); return 0.04; };
export const darkCloth = (out, p, n, w) => { team(out, 0.55 * rough(p, 0.9)); return 0.02; };
// A coat with white lapels and crossed belts, on a body that looks along +x.
export const coat = (out, p, n, w) => {
  team(out, rough(p, 0.9, 0.3));
  if (p[0] > 0 && Math.abs(p[1]) < 0.2) over(out, TRIM, 0.9);
  const a = Math.abs(p[1] - p[2] * 0.62 - 0.1), b = Math.abs(p[1] + p[2] * 0.62 + 0.1);
  if (a < 0.34 || b < 0.34) over(out, hex("#efe8d6"));
  return 0.04;
};
export const flag = (out, p, n, w, o) => {
  team(out, 0.95);
  const x = p[0] / o.size[0], z = p[2] / o.size[2];
  if (x < -0.6) over(out, hex("#f3ead0"));
  if (Math.abs(z) > 0.84) over(out, hex("#e0b64c"));
  return 0;
};
export const banner = (out, p, n, w, o) => {
  team(out, rough(p, 0.7, 0.3));
  const x = Math.abs(p[0]) / o.size[0], z = Math.abs(p[2]) / o.size[2];
  if (x > 0.74 || z > 0.9) over(out, hex("#e0b64c"));
  if (Math.hypot(p[0], p[2] - o.size[2] * 0.15) < o.size[0] * 0.42) over(out, hex("#f3ead0"));
  return 0;
};
export const steel = (out, p) => { put(out, hex("#aab3bb"), rough(p, 2, 0.25)); return 0.9; };
export const helmet = (out, p) => { put(out, hex("#7f8a94"), rough(p, 2, 0.3)); return 0.9; };
export const char = plain("#2d231b", 0, 0.6);
export const soil = (out, p, n, w) => { put(out, hex("#6b4a2e"), 0.75 + 0.5 * noise(w[0] * 0.9, w[1] * 1.3, w[2])); return 0; };
export const iron = (out, p) => { put(out, hex("#3b3d42"), rough(p, 2, 0.4)); return 0.5; };
export const brass = plain("#d9a53a", 0.8);
export const skin = plain("#d99b72", 0.03, 0.1);
export const wood = (out, p) => { put(out, hex("#866040"), 0.7 + 0.6 * noise(p[0] * 2.2, p[1] * 2.2, p[2] * 0.35)); return 0.03; };
export const paleWood = (out, p) => { put(out, hex("#b08a5c"), 0.7 + 0.6 * noise(p[0] * 2.4, p[1] * 2.4, p[2] * 0.35)); return 0.03; };
export const bark = (out, p, n, w) => { put(out, hex("#6b5138"), 0.55 + 0.8 * noise(p[0] * 2.5, p[1] * 2.5, p[2] * 0.6)); if (n[2] > 0.3) mix(out, MOSS, 0.3); return 0; };
export const birch = (out, p) => { put(out, hex("#d9d4c2"), rough(p, 1.4)); if (noise(p[0] * 0.8, p[1] * 0.8, p[2] * 3.4) > 0.68) mix(out, SOOT, 0.8); return 0; };
export const endGrain = (out, p) => { const r = Math.hypot(p[0], p[1]); put(out, hex("#cfa470"), 0.8 + 0.25 * Math.sin(r * 9)); return 0; };
export const leather = (out, p) => { put(out, hex("#6a4527"), rough(p)); return 0.12; };

// Which way a wall runs at a point, and how far along it that is.
const along = (p, o) => (Math.abs(p[0]) - o.size[0] > Math.abs(p[1]) - o.size[1] ? p[1] + 50.3 : p[0]);
const round = (o) => o.kind === 3; // towers count around the middle
const around = (p, o) => (round(o) ? Math.atan2(p[1], p[0]) * o.size[0] : along(p, o));

// Stones or bricks in rows, `long` by `high`, with sunk mortar.
function masonry(color, mortar, long, high, deep, spread, moss = 0) {
  const c = hex(color), m = hex(mortar);
  const cell = (p, o) => {
    const v = (p[2] + 60) / high, row = Math.floor(v), u = around(p, o) / long + (row & 1) * 0.5 + 0.24 * (hash(row, 3) - 0.5), column = Math.floor(u);
    return [row, column, Math.min(u - column, 1 - u + column) * long, Math.min(v - row, 1 - v + row) * high];
  };
  return carved(deep, (p, o) => {
    if (Math.abs(p[2]) > o.size[2] - 0.05) return deep * 0.6;
    const [row, column, a, b] = cell(p, o);
    return deep * Math.min(1, Math.min(a, b) / (high * 0.24)) * (0.65 + 0.35 * hash(row, column, 5));
  }, (out, p, n, w, o) => {
    if (n[2] > 0.8) { put(out, c, 0.95 * rough(p, 0.9, 0.5)); return 0.02; }
    const [row, column, a, b] = cell(p, o);
    put(out, c, 1 - spread / 2 + spread * hash(row, column, 2) + 0.25 * (noise(p[0] * 2.4, p[1] * 2.4, p[2] * 2.4) - 0.5));
    if (hash(row, column, 9) > 0.8) mix(out, hex("#8d7a62"), 0.3);
    if (Math.min(a, b) < high * 0.1) mix(out, m, 0.85);
    grime(out, w);
    if (moss) mix(out, MOSS, moss * smooth(0.55, 0.8, noise(w[0] * 0.3, w[1] * 0.3, w[2] * 0.3)));
    return 0.03;
  });
}
export const stones = masonry("#aaa191", "#5d564a", 2.7, 1.5, 0.3, 0.45, 0.35);
export const brick = masonry("#b0644a", "#a08d78", 1.5, 0.72, 0.09, 0.45);
export const tower = masonry("#cfc3a8", "#8d8268", 3.1, 1.7, 0.22, 0.25);

// Overlapping boards along a wall.
const boards = (color, high) => { const c = hex(color); return carved(0.28, (p, o) => {
  if (Math.abs(p[2]) > o.size[2] - 0.02) return 0;
  const v = (p[2] + 60) / high; return 0.26 * (1 - (v - Math.floor(v)));
}, (out, p, n, w, o) => {
  const v = (p[2] + 60) / high, row = Math.floor(v), u = along(p, o), piece = Math.floor(u / 7 + hash(row, 4));
  put(out, c, 0.84 + 0.22 * hash(row, piece, 6) + 0.2 * (noise(u * 0.5, p[2] * 6, 4) - 0.5));
  if (v - row < 0.12) mix(out, SOOT, 0.45);
  grime(out, w);
  return 0.02;
}); };
export const clapboard = boards("#e4d8ba", 1.35);
export const barnboard = boards("#9b6b47", 1.6);

export const planks = carved(0.12, (p, o) => { const u = along(p, o) / 1.35, k = u - Math.floor(u); return 0.12 * Math.min(1, Math.min(k, 1 - k) * 9); }, (out, p, n, w, o) => {
  const u = along(p, o) / 1.35, k = Math.floor(u);
  put(out, hex("#94683f"), 0.68 + 0.45 * hash(k, 5) + 0.35 * (noise(u * 6, p[2] * 0.7) - 0.5));
  if (Math.min(u - k, 1 - u + k) < 0.07) mix(out, SOOT, 0.8);
  return 0.02;
});
export const deck = (out, p, n, w) => { const u = p[0] / 1.5, k = Math.floor(u); put(out, hex("#a68459"), 0.68 + 0.45 * hash(k, 15) + 0.3 * (noise(u * 6, p[1] * 0.7) - 0.5)); if (Math.min(u - k, 1 - u + k) < 0.09) mix(out, SOOT, 0.85); return 0.02; };
// Round logs, one on the other.
export const logs = carved(0.7, (p, o) => { const v = (p[2] + 60) / 2.1, k = (v - Math.floor(v)) * 2 - 1; return 0.7 * Math.sqrt(Math.max(0, 1 - k * k)); }, (out, p, n, w, o) => {
  const v = (p[2] + 60) / 2.1, row = Math.floor(v), u = along(p, o);
  put(out, hex("#8f6844"), 0.7 + 0.35 * hash(row, 8) + 0.5 * (noise(u * 0.35, p[2] * 4, row) - 0.4));
  const k = v - row; if (Math.min(k, 1 - k) < 0.1) mix(out, hex("#b5a47f"), 0.55);
  grime(out, w, 3);
  return 0.02;
});

// Rows of shingles that follow the slope of a roof.
function shingled(name, high, long, deep, gloss = 0.05, much = 0) {
  const cell = (p, o) => {
    const [a, b, c] = o.size, tall = o.kind === 3 ? 2 * c : c;
    const side = o.kind === 4 || (o.kind === 5 && Math.abs(p[1]) / b > Math.abs(p[0]) / a);
    const v = ((o.kind === 3 ? p[2] + c : p[2]) * Math.hypot(1, (o.kind === 3 ? a : b) / tall)) / high, row = Math.floor(v);
    const u = (o.kind === 3 ? Math.atan2(p[1], p[0]) * a * 0.7 : side ? p[0] + (p[1] > 0 ? 0 : 30.7) : p[1] + 71.3) / long + (row & 1) * 0.5;
    return [row, Math.floor(u), v - row, u - Math.floor(u)];
  };
  const color = hex(name);
  return carved(deep, (p, o) => {
    if (o.kind === 4 && Math.abs(p[0]) > o.size[0] - 0.03) return 0;
    const [row, column, v, u] = cell(p, o);
    return deep * (1 - v * 0.85) * (0.7 + 0.3 * hash(row, column, 3)) * Math.min(1, Math.min(u, 1 - u) * 11);
  }, (out, p, n, w, o) => {
    if (o.kind === 4 && Math.abs(n[0]) > 0.75) { put(out, hex("#8c6a48"), 0.8); return 0; }
    const [row, column, v, u] = cell(p, o);
    put(out, color, 0.72 + 0.5 * hash(column, row, 7) + 0.3 * (noise(p[0] * 0.25, p[1] * 0.25, p[2] * 0.25) - 0.5));
    dye.much = much;
    if (v < 0.16) mix(out, SOOT, 0.4);
    if (Math.min(u, 1 - u) < 0.05) mix(out, SOOT, 0.55);
    mix(out, MOSS, 0.4 * smooth(0.6, 0.85, noise(p[0] * 0.18 + 9, p[1] * 0.3, p[2] * 0.2)));
    return gloss;
  });
}
export const roof = shingled("#8f9d92", 1.7, 1.75, 0.3, 0.1, 0.6);
export const shakes = shingled("#94714d", 1.9, 1.4, 0.34);

export const dark = plain("#1b140e");
// The fire in a furnace.
export const ember = (out, p) => { put(out, hex("#ff8a2a"), 0.8 + 0.5 * noise(p[0] * 1.2, p[1], p[2] * 1.2)); mix(out, hex("#ffe08a"), smooth(0.45, 0.8, noise(p[0] * 0.9 + 4, 2, p[2] * 0.9))); return -1; };
export const glass = (out, p, n, w, o) => {
  put(out, hex("#40586c"), 0.8 + 0.6 * smooth(-1, 1, (p[2] + p[0]) / (o.size[2] + o.size[0])));
  if (Math.abs(p[0]) < 0.13 || Math.abs(p[2]) < 0.13) put(out, hex("#efe6cf"));
  return 0.7;
};
export const white = plain("#efe6d0", 0.03, 0.12);
export const clock = (out, p) => {
  const r = Math.hypot(p[0], p[2]);
  put(out, r > 1.75 ? hex("#c99a35") : hex("#f7f0dc"));
  if (r < 1.7 && ((Math.abs(p[0]) < 0.17 && p[2] > -0.2 && p[2] < 1.35) || (Math.abs(p[2]) < 0.17 && p[0] > -0.2 && p[0] < 1.0))) put(out, SOOT);
  return 0.1;
};

// `tip` is the color where the leaves meet the sun.
export const leaves = (color, tip, spread = 0.45) => { const c = hex(color), t = hex(tip); return (out, p, n, w, o) => {
  const own = hash(Math.round(o.at[0] * 31), Math.round(o.at[1] * 31), Math.round(o.at[2] * 31));
  put(out, c, 1 - spread / 2 + spread * own + 0.5 * (noise(w[0] * 2.2, w[1] * 2.2, w[2] * 2.2) - 0.5));
  mix(out, t, clamp(0.15 + 0.5 * own * n[2] + 0.25 * noise(w[0] * 0.3, w[1] * 0.3, w[2] * 0.3)) * 0.8);
  return 0;
}; };
export const rock = (color, moss = 0.6) => { const c = hex(color); return (out, p, n, w) => {
  put(out, c, 0.74 + 0.34 * noise(w[0] * 0.45, w[1] * 0.45, w[2] * 0.9) + 0.2 * noise(w[0] * 1.7, w[1] * 1.7, w[2] * 2.6));
  mix(out, MOSS, moss * smooth(0.45, 0.75, noise(w[0] * 0.35, w[1] * 0.35, 8)) * smooth(0.1, 0.8, noise(w[0] * 2, w[1] * 2, w[2])));
  return 0.04;
}; };
export const nugget = plain("#f2b526", 1);
export const straw = (out, p) => { put(out, hex("#dcb765"), 0.78 + 0.4 * noise(Math.hypot(p[0], p[1]) * 5, Math.atan2(p[1], p[0]) * 3, p[2])); return 0.03; };
export const sail = (out, p, n, w) => { put(out, hex("#efe5cc"), rough(p, 0.6, 0.25)); return 0; };
export const wheat = (out, p, n, w, o) => { const k = clamp((p[2] + o.size[2]) / (2 * o.size[2])); put(out, hex("#8c8a3a")); mix(out, hex("#e3bb57"), smooth(0.1, 0.6, k)); out[0] *= rough(w, 1); return 0; };

// ---- Only for icons
export const parchment = (out, p) => { put(out, hex("#ecd9ab"), rough(p, 0.8, 0.22)); if (Math.abs(p[2] / 1.3 - Math.round(p[2] / 1.3)) < 0.2 && Math.abs(p[0]) < 4.4 && Math.abs(p[2]) < 6) mix(out, hex("#6b5032"), 0.75); return 0; };
export const emblem = (out, p, n, w, o) => { // a shield in four parts
  const plain = p[0] * p[2] > 0;
  if (plain) put(out, hex("#efe4c6"), rough(p, 0.8, 0.2)); else team(out, rough(p, 0.8, 0.25));
  if (Math.abs(p[0]) < 0.42 || Math.abs(p[2]) < 0.42) over(out, hex("#d9a53a"));
  return 0.25;
};
