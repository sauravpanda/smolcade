// Materials: each sets the color of a point (`p` in the shape's own space, `w` in the
// world) and returns how much it shines. Below 0 it glows and takes no light.
import { hash, noise } from "./render.mjs";

const hex = (text) => [1, 3, 5].map((i) => (parseInt(text.slice(i, i + 2), 16) / 255) ** 2);
const put = (out, color, k = 1) => { out[0] = color[0] * k; out[1] = color[1] * k; out[2] = color[2] * k; };
const mix = (out, color, t) => { for (let i = 0; i < 3; i++) out[i] += (color[i] - out[i]) * t; };
const rough = (w, f = 1.3) => 0.82 + 0.36 * noise(w[0] * f, w[1] * f, w[2] * f);

export const TEAMS = [hex("#3f7ad6"), hex("#d0412f")];
const ROOFS = [hex("#48689a"), hex("#a5472f")];
const WHITE = hex("#e9e2cf"), LEATHER = hex("#5b3b22");

export const plain = (color, gloss = 0) => { const c = hex(color); return (out, p, n, w) => { put(out, c, rough(w)); return gloss; }; };
export const glow = (color) => { const c = hex(color); return (out) => { put(out, c); return -1; }; };
export const cloth = (out, p, n, w, team) => { put(out, TEAMS[team], rough(w, 1.8)); return 0.05; };
// A coat with white belts crossed over the chest.
export const coat = (out, p, n, w, team) => {
  put(out, TEAMS[team], rough(w, 1.8));
  if (Math.abs(p[1] - p[2] * 0.75) < 0.42 || Math.abs(p[1] + p[2] * 0.75) < 0.42) mix(out, WHITE, 0.9);
  return 0.05;
};
export const steel = (out, p, n, w) => { put(out, hex("#b4bcc4"), 0.8 + 0.3 * noise(w[0] * 2, w[1] * 2, w[2] * 2)); return 0.9; };
export const brass = plain("#d9a93f", 0.8);
export const skin = plain("#d9a27c", 0.05);
export const wood = (out, p, n, w) => { put(out, hex("#8a6238"), 0.75 + 0.5 * noise(w[0] * 0.8, w[1] * 0.8, w[2] * 4)); return 0.05; };
export const leather = (out, p, n, w) => { put(out, LEATHER, rough(w)); return 0.15; };

export const planks = (out, p, n) => {
  const along = Math.abs(n[0]) > 0.6 ? p[1] : p[0], k = Math.floor(along / 1.15);
  put(out, hex("#93693f"), 0.72 + 0.4 * hash(k, 5) + 0.18 * noise(along * 5, p[2] * 0.6));
  if (along / 1.15 - k < 0.13) mix(out, [0.03, 0.018, 0.01], 0.75);
  return 0;
};
// Plaster between dark beams.
export const timbered = (out, p, n) => {
  const along = Math.abs(n[0]) > 0.6 ? p[1] : p[0];
  put(out, hex("#e3d3ae"), 0.85 + 0.25 * noise(along * 0.9, p[2] * 0.9, 3));
  const cell = ((along + 40) % 4) - 2, high = ((p[2] + 40) % 4) - 2;
  if (Math.abs(cell) > 1.68 || Math.abs(high) > 1.66 || (Math.abs(cell - high) < 0.28 && hash(Math.floor((along + 40) / 4), 9) > 0.5)) put(out, hex("#5a3d24"), 0.9);
  return 0;
};
export const stones = (out, p, n) => {
  const along = Math.abs(n[0]) > 0.6 ? p[1] : p[0], up = Math.abs(n[2]) > 0.7 ? p[1] : p[2];
  const row = Math.floor(up / 1.25), shift = along + (row & 1) * 1.1, column = Math.floor(shift / 2.2);
  put(out, hex("#a39b8a"), 0.68 + 0.45 * hash(column, row, 2) + 0.2 * noise(along * 3, up * 3));
  if (up / 1.25 - row < 0.14 || shift / 2.2 - column < 0.08) mix(out, hex("#4c463c"), 0.75);
  return 0.03;
};
// Rows of shingles that follow the slope.
const shingled = (colors) => (out, p, n, w, team) => {
  const along = Math.abs(n[0]) > Math.abs(n[1]) ? w[1] : w[0];
  const row = Math.floor(w[2] / 0.8), shift = along + (row & 1) * 0.65, column = Math.floor(shift / 1.3);
  put(out, colors[team % colors.length], 0.62 + 0.55 * hash(column, row, 7) + 0.15 * noise(along * 0.4, w[2] * 0.4));
  const v = w[2] / 0.8 - row;
  if (v < 0.24) mix(out, [0.02, 0.02, 0.025], 0.5);
  if (shift / 1.3 - column < 0.09) mix(out, [0.02, 0.02, 0.025], 0.35);
  return 0.06;
};
export const roof = shingled(ROOFS);
export const thatch = shingled([hex("#b08a4c")]);
export const dark = plain("#20160e");
export const glass = (out) => { put(out, hex("#33475a")); return 0.9; };
export const leaves = (color) => { const c = hex(color); return (out, p, n, w) => { put(out, c, 0.55 + 0.95 * noise(w[0] * 1.7, w[1] * 1.7, w[2] * 1.7)); mix(out, hex("#c0c25a"), 0.16 * Math.max(0, n[2]) * noise(w[0] * 3, w[1] * 3, 5)); return 0; }; };
export const rock = (color) => { const c = hex(color); return (out, p, n, w) => {
  put(out, c, 0.62 + 0.7 * noise(w[0] * 0.8, w[1] * 0.8, w[2] * 1.6));
  if (n[2] > 0.72) mix(out, hex("#68713c"), 0.55 * noise(w[0] * 0.5, w[1] * 0.5, 8));
  return 0.05; }; };
export const nugget = plain("#f7c22e", 1);
export const hide = (color) => plain(color, 0.18);
export const sail = (out, p, n, w, team) => { put(out, WHITE, 0.9 + 0.15 * noise(w[0], w[2])); if (Math.abs(p[0]) < 0.45 || Math.abs(p[2]) < 0.45) mix(out, TEAMS[team], 0.85); return 0; };
export { hex };
