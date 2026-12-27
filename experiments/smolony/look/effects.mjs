// Smoke, fire, marks on the ground, and the wood and paper behind the buttons.
import { hash, noise, paint } from "./render.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
const shade = (c, k) => c.map((v) => clamp(v * k));

// `kind`: smoke of a chimney, of a gun, or of a fire.
export const puff = (frame, frames, kind, density) => paint(20, 20, density, (x, y) => {
  const t = (frame + 1) / frames, dx = (x - 10) / 10, dy = (y - 10) / 10, gun = kind === "gun";
  const r = Math.hypot(dx, dy) + (noise(x * 0.3 + frame * 0.25, y * 0.3 + frame * 0.35, gun ? 5 : 9) - 0.5) * 0.5 + (noise(x * 0.8, y * 0.8 + frame * 0.4, 12) - 0.5) * 0.12;
  const size = gun ? 0.42 + 0.5 * Math.sqrt(t) : 0.34 + 0.52 * t, body = 1 - smooth(size * 0.35, size, r);
  const lit = 0.8 + 0.2 * noise(x * 0.35, y * 0.35, 7) - (dx * 0.5 + dy) * 0.1;
  const color = { gun: [0.96, 0.94, 0.88], chimney: [0.84, 0.83, 0.82], fire: mix([0.2, 0.17, 0.15], [0.4, 0.38, 0.37], t) }[kind];
  return [...shade(color, lit), body * (gun ? 0.92 * (1 - t) ** 0.8 : (kind === "fire" ? 0.8 : 0.62) * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.7)];
});

// Flames that come back after FIRE pictures: the noise wanders in a circle, and rises.
export const FIRE = 8;
export const fire = (frame, density) => paint(16, 22, density, (x, y) => {
  const t = frame / FIRE, up = (21 - y) / 21, a = t * Math.PI * 2;
  // Two copies of the rising noise fade into each other, so that there is no jump.
  const rise = (f, z) => { const n = (k) => noise(x * f, (y + (t + k) * 9) * f * 0.72, z); return n(0) * (1 - t) + n(-1) * t; };
  const sway = Math.sin(a + up * 4.5) * 1.1 * up, dx = Math.abs(x - 8 - sway) / 8;
  const wide = 0.86 * (1 - up) ** 0.75 * smooth(-0.05, 0.16, up);
  const flame = wide - dx + 0.85 * (rise(0.42, 3) - 0.5) * (0.5 + up) + 0.35 * (rise(1.05, 8) - 0.5);
  const heat = flame * 1.9 + (0.45 - up) * 0.55;
  const c = heat < 0.25 ? mix(rgb("#b3280e"), rgb("#f0651a"), smooth(-0.1, 0.25, heat)) : heat < 0.6 ? mix(rgb("#f0651a"), rgb("#ffb52e"), smooth(0.25, 0.6, heat)) : mix(rgb("#ffb52e"), rgb("#fff3b8"), smooth(0.6, 1.05, heat));
  return [...c, smooth(0, 0.13, flame) * 0.95];
});

// The flash of a shot, two pictures for each of 8 directions.
export const flash = (frame, density) => paint(20, 20, density, (x, y) => {
  const a = Math.floor(frame / 2) * Math.PI / 4, u = ((x - 10) * Math.cos(a) + (y - 10) * Math.sin(a)) / 10, v = Math.abs(-(x - 10) * Math.sin(a) + (y - 10) * Math.cos(a)) / 4, long = [1, 0.7][frame % 2];
  const flame = (1 - u / long) * 0.8 - v * (1.5 - u) + 0.4 * (noise(x * 0.9, y * 0.9, frame) - 0.4) - Math.max(0, 0.2 - u) * v * 9;
  return [...mix(rgb("#ff8a24"), rgb("#fff6c8"), smooth(0.1, 0.45, flame)), smooth(0, 0.16, flame) * smooth(0, 0.06, u)];
});

// ---- Marks

// Around the feet of who is selected, and where an order goes. It lies on the ground.
export const ring = (kind, density) => paint(24, 17, density, (x, y) => {
  const d = Math.hypot((x - 12) / 10.6, (y - 8.5) / 7.1), line = 1 - smooth(0.05, 0.095, Math.abs(d - 0.93)), glow = 0.3 * (1 - smooth(0, 0.17, Math.abs(d - 0.93)));
  return [...mix(rgb(["#2f3a18", "#4a130a"][kind]), rgb(["#f4ffc0", "#ff6b45"][kind]), smooth(0.35, 0.7, line)), Math.max(line, glow, d < 0.9 ? 0.1 : 0)];
}, 3);
export const plot = (kind, density) => paint(10, 10, density, (x, y) => {
  const edge = Math.min(x, y, 10 - x, 10 - y);
  return [...rgb(["#a6ee7c", "#ff5a42"][kind]), edge < 0.5 ? 0.75 : 0.3];
});

// ---- Wood and paper

const grain = (x, y, seed) => 0.8 + 0.28 * noise(x * 0.09, y * 1.5, seed) + 0.2 * noise(x * 0.35, y * 4.2, seed + 3);
// Two planks that repeat after 64 by 16 units.
export const board = (density) => paint(64, 16, density, (x, y) => {
  const row = y < 8 ? 0 : 1, v = y % 8, joint = row ? 40 : 12, off = Math.abs(((x - joint + 96) % 64) - 32);
  const u = ((x - joint) + 64) % 64, fade = smooth(0, 6, Math.min(u, 64 - u));
  let c = shade(rgb("#5d3d23"), (grain(u, y, row * 9 + 1) * fade + grain(64 - u, y, row * 9 + 5) * (1 - fade)) * (1.12 - 0.028 * v));
  if (v < 0.35) c = shade(c, 1.35);
  if (v > 7.5) c = shade(c, 0.4);
  if (off > 31.6) c = shade(c, 0.45);
  for (const s of [-2.2, 2.2]) if (Math.hypot(((x - joint - s + 96) % 64) - 32, v - 4) < 0) c = shade(c, 0.4);
  const nail = Math.min(Math.hypot(u - 2, v - 4), Math.hypot(u - 62, v - 4));
  if (nail < 0.6) c = nail < 0.35 ? rgb("#8d8a80") : shade(c, 0.5);
  return [...c, 1];
});
// A painted panel in a frame of brass. `look`: ready, special or off.
export const button = (w, h, look, density) => paint(w, h, density, (x, y) => {
  const R = 3, qx = Math.max(R - x, x - w + R, 0), qy = Math.max(R - y, y - h + R, 0), edge = R - Math.hypot(qx, qy) - (qx || qy ? 0 : 0), d = qx && qy ? edge : Math.min(x, y, w - x, h - y);
  if (d < 0) return [0, 0, 0, 0];
  const face = [rgb("#2f588f"), rgb("#a26a1c"), rgb("#4b4137")][look], metal = [rgb("#d8aa4c"), rgb("#f3cf74"), rgb("#7d7059")][look];
  const top = y < h / 2 && y <= Math.min(x, w - x), left = x < Math.min(y, h - y);
  let c;
  if (d < 0.45) c = rgb("#1c120a");
  else if (d < 1.65) c = shade(metal, (top ? 1.16 : left ? 1.05 : 0.68) * (0.9 + 0.2 * noise(x * 0.6, y * 0.6, 3)));
  else if (d < 2.1) c = rgb("#20160d");
  else {
    c = shade(face, (1.22 - 0.42 * (y / h)) * (0.92 + 0.16 * noise(x * 0.14, y * 1.7, look)));
    if (d < 3.6 && !top && !left) c = shade(c, 1.12);
    if (d < 3.8 && (top || left)) c = shade(c, 0.74);
  }
  return [...c, smooth(0, 0.18, d)];
}, 3);
// Old paper with a frame, for the title and the end.
export const paper = (w, h, density) => paint(w, h, density, (x, y) => {
  const edge = Math.min(x, y, w - x, h - y) + 2.4 * (noise(x * 0.11, y * 0.11, 2) - 0.6) + 1.1 * (noise(x * 0.5, y * 0.5, 4) - 0.5), in1 = Math.min(x, y, w - x, h - y);
  let c = shade(rgb("#ecd8ab"), 0.88 + 0.14 * noise(x * 0.03, y * 0.04, 1) + 0.08 * noise(x * 0.4, y * 0.5, 6));
  c = mix(rgb("#8f6530"), c, smooth(0, 13, edge));
  const line = Math.min(Math.abs(in1 - 9), Math.abs(in1 - 11));
  if (line < 0.45) c = mix(c, rgb("#7a4f22"), 0.75);
  return [...c, smooth(-0.2, 0.7, edge)];
});
