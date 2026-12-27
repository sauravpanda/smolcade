// Flat pictures: grass, paths, water, smoke. Each function gives a picture as RGBA bytes.
// Paths and rivers are blots that the game lays along a line. They overlap, so that they
// look like one piece of any shape.
import { hash, noise, paint } from "./render.mjs";

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (text) => [1, 3, 5].map((i) => parseInt(text.slice(i, i + 2), 16) / 255);
const shade = (c, k) => c.map((v) => clamp(v * k));

// Noise that comes back after `size` units, for a tile without seams.
function wrapped(x, y, cells, size, seed) {
  const u = (x / size) * cells, v = (y / size) * cells, X = Math.floor(u), Y = Math.floor(v), f = (t) => t * t * (3 - 2 * t);
  const at = (i, j) => hash(((i % cells) + cells) % cells, ((j % cells) + cells) % cells, seed), p = f(u - X), q = f(v - Y);
  return (at(X, Y) * (1 - p) + at(X + 1, Y) * p) * (1 - q) + (at(X, Y + 1) * (1 - p) + at(X + 1, Y + 1) * p) * q;
}

// Grass: many thousand single blades, each with a dark root and a light tip.
export const TILE = 256;
const MEADOWS = [["#59742f", "#7c9040"], ["#8d8743", "#b0a25a"], ["#3d5f28", "#527534"], ["#6f9438", "#93b04a"], ["#6d7a35", "#97934f"]];
// `kind` 0 is the common grass. The others lie on it as patches with a loose edge.
function lawn(W, H, density, kind) {
  const w = W * density, h = H * density, picture = new Float32Array(w * h * 3), [dull, light] = MEADOWS[kind].map(rgb);
  const base = (x, y) => {
    const broad = wrapped(x, y, 4, TILE, 1 + kind * 20) * 0.55 + wrapped(x, y, 11, TILE, 2 + kind * 20) * 0.45, c = mix(dull, light, smooth(0.25, 0.75, broad));
    return kind ? c : mix(mix(c, rgb("#97934f"), 0.24 * smooth(0.6, 0.86, wrapped(x, y, 9, TILE, 6))), rgb("#47682e"), 0.24 * smooth(0.6, 0.85, wrapped(x, y, 7, TILE, 8)));
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) picture.set(shade(base(x / density, y / density), 0.8 + 0.12 * wrapped(x / density, y / density, 128, TILE, 3)), (y * w + x) * 3);
  const blades = Math.round(W * H * 1.5);
  for (let i = 0; i < blades; i++) {
    // From the top down, so that nearer blades cover further ones.
    const x = hash(i, 1, kind) * W, y = ((i + hash(i, 2)) / blades) * H, long = (kind === 1 ? 1.6 : 1.3) + 1.7 * hash(i, 3), lean = (hash(i, 4) - 0.42) * 1.7;
    if (wrapped(x, y, 23, TILE, 12) < 0.3 && hash(i, 7) > 0.35) continue;
    const c = shade(base(x, y), 0.86 + 0.42 * hash(i, 5)), warm = 0.12 * hash(i, 6), steps = Math.ceil(long * density * 1.4);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, px = (x + lean * t * t) * density, py = (y - long * t * 0.8) * density, bright = 0.76 + 0.44 * t, strong = 0.8 * (1 - 0.45 * t);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const X = Math.floor(px) + dx, Y = Math.floor(py) + dy, k = strong * (1 - Math.abs(px - X)) * (1 - Math.abs(py - Y));
        const at = ((((Y % h) + h) % h) * w + (((X % w) + w) % w)) * 3;
        picture[at] += ((c[0] + warm) * bright - picture[at]) * k;
        picture[at + 1] += ((c[1] + warm * 0.8) * bright - picture[at + 1]) * k;
        picture[at + 2] += (c[2] * bright - picture[at + 2]) * k;
      }
    }
  }
  const bytes = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = x / density, v = y / density;
    // Towards the edge, blades of both kinds stand among each other.
    const d = kind ? inside(u, v, W, H, 3 + kind * 7, 0.7, 0.3) - 0.1 + 0.3 * (noise(u * 1.9, v * 0.6, kind) - 0.5) + 0.2 * (noise(u * 0.7, v * 0.5, kind + 9) - 0.5) : 1;
    const alpha = kind ? 0.85 * smooth(0.02, 0.5, d) : 1;
    if (alpha < 0.01) continue;
    for (let k = 0; k < 3; k++) bytes[i * 4 + k] = Math.round(255 * clamp(picture[i * 3 + k]));
    bytes[i * 4 + 3] = Math.round(255 * alpha);
  }
  return { width: w, height: h, bytes };
}
export const grass = (density) => lawn(TILE, TILE, density, 0);
export const meadow = (w, h, i, density) => lawn(w, h, density, i + 1);

// How deep a point is inside a blot: 1 in the middle, 0 at the edge on average.
const inside = (x, y, w, h, seed, rag, fine = 0.5) => 1 - Math.hypot((x / w - 0.5) * 2, (y / h - 0.5) * 2) + rag * (noise(x * 0.09, y * 0.12, seed) - 0.5) + rag * fine * (noise(x * 0.3, y * 0.4, seed + 50) - 0.5);

// Trodden earth. Its edge breaks up into blades of grass.
export const dirt = (w, h, seed, density) => paint(w, h, density, (x, y) => {
  const d = inside(x, y, w, h, seed, 0.5) + 0.34 * (noise(x * 1.5, y * 0.55, seed + 9) - 0.5) - 0.22;
  let c = mix(rgb("#8d7147"), rgb("#ab8f61"), noise(x * 0.12, y * 0.16, 70 + seed));
  c = shade(c, 0.84 + 0.2 * noise(x * 0.8, y * 1.1, seed) + 0.14 * noise(x * 1.9 + y * 0.8, y * 2.2 - x * 0.9, seed + 1));
  // Round pebbles with a light side and a shadow.
  const X = Math.floor(x / 1.7), Y = Math.floor(y / 1.3);
  if (hash(X, Y, seed) > 0.86) {
    const px = (X + 0.3 + 0.4 * hash(X, Y, 1)) * 1.7, py = (Y + 0.35 + 0.3 * hash(X, Y, 2)) * 1.3, r = 0.24 + 0.32 * hash(X, Y, 3), u = (x - px) / r, v = (y - py) / (r * 0.75);
    if (Math.hypot(u - 0.5, v - 0.2) < 1.1) c = shade(c, 0.72);
    if (Math.hypot(u, v) < 1) c = shade(rgb("#b5a88c"), 0.95 - 0.2 * u - 0.15 * v);
  }
  return [...mix(shade(c, 0.78), c, smooth(0, 0.3, d)), smooth(-0.02, 0.2, d) * 0.96];
});

// Paving. Whole stones are missing towards the edge.
export const cobble = (w, h, density) => paint(w, h, density, (x, y) => {
  let near = 9, next = 9, own = 0, cx = 0, cy = 0;
  const X = Math.floor(x / 3.2), Y = Math.floor(y / 2.3);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const a = X + i, b = Y + j, px = (a + 0.5 + 0.55 * (hash(a, b, 1) - 0.5) + (b & 1) * 0.5 - 0.25) * 3.2, py = (b + 0.5 + 0.4 * (hash(a, b, 2) - 0.5)) * 2.3;
    const d = Math.hypot((x - px) / 1.7, (y - py) / 1.22);
    if (d < near) { next = near; near = d; own = hash(a, b, 3); cx = px; cy = py; } else if (d < next) next = d;
  }
  const depth = inside(cx, cy, w, h, 5, 0.35) + 0.25 * (own - 0.5), gap = next - near;
  const lit = 0.8 + 0.3 * own + 0.16 * clamp(((cx - x) * 0.7 + (cy - y) * 0.6) / 1.6, -1, 1) + 0.1 * noise(x * 2.4, y * 2.4, 6);
  const c = mix(mix(rgb("#a99f8b"), rgb("#b9a27c"), hash(cx * 10, cy * 10)), rgb("#8b8f8c"), 0.5 * hash(cy * 10, cx * 10));
  const line = smooth(0.1, 0.34, gap), body = smooth(0.08, 0.16, depth);
  return [...mix(rgb("#6e6047"), shade(c, lit), line), body * mix([0.75], [1], line)[0]];
});

// The layers of a river, from the bank to the deep middle. All have the same edge.
export const RIVER = ["bank", "earth", "foam", "shallow", "deep"];
export const river = (layer, w, h, seed, density) => paint(w, h, density, (x, y) => {
  const d = inside(x, y, w, h, seed * 7 + 2, 0.24, 0.3) - 0.14, fine = noise(x * 0.9, y * 1.2, seed), grain = noise(x * 2.6, y * 3, seed + 4);
  if (layer === "bank") return [...shade(mix(rgb("#77743f"), rgb("#b7a072"), smooth(0.04, 0.16, d)), 0.86 + 0.16 * fine + 0.1 * grain), smooth(0, 0.12, d + 0.14 * (noise(x * 1.4, y * 0.5, seed + 8) - 0.5)) * 0.95];
  if (layer === "earth") return [...shade(rgb("#6a5135"), 0.7 + 0.35 * fine + 0.2 * grain), smooth(0.1, 0.13, d)];
  if (layer === "foam") return [...rgb("#d4dfcf"), 0.75 * smooth(0.135, 0.16, d + 0.03 * (fine - 0.5))];
  const broad = noise(x * 0.06, y * 0.1, seed + 30);
  if (layer === "shallow") return [...shade(mix(rgb("#5c9087"), rgb("#3f7a80"), smooth(0.16, 0.42, d)), 0.94 + 0.1 * broad), smooth(0.155, 0.19, d)];
  return [...mix(rgb("#2d6474"), rgb("#28586a"), broad), 0.9 * smooth(0.28, 0.62, d)];
}, layer === "deep" ? 1 : 2);

// Light on the waves. It comes, moves and goes in `frames` pictures.
export const ripple = (kind, frame, frames, density) => paint(30, 9, density, (x, y) => {
  const t = frame / frames, life = Math.sin(Math.PI * (frame + 0.5) / frames);
  let a = 0;
  for (let i = 0; i < 3; i++) {
    const cx = 9 + 6 * i + 3 * hash(kind, i) + t * 3, cy = 2.4 + 2.1 * i + 0.8 * hash(kind, i, 2), long = 4 + 4 * hash(kind, i, 3);
    const u = (x - cx) / long, bend = cy + 0.55 * Math.sin(x * 0.8 + kind + t * 3) ;
    a += Math.exp(-(((y - bend) / 0.3) ** 2)) * Math.max(0, 1 - u * u);
  }
  return [...rgb("#cfe6e0"), clamp(a) * life * 0.55];
}, 2);

export const puff = (frame, frames, gun, density) => paint(20, 20, density, (x, y) => {
  const t = (frame + 1) / frames, dx = (x - 10) / 10, dy = (y - 10) / 10;
  const r = Math.hypot(dx, dy) + (noise(x * 0.3 + frame * 0.25, y * 0.3 + frame * 0.35, gun ? 5 : 9) - 0.5) * 0.5 + (noise(x * 0.8, y * 0.8 + frame * 0.4, 12) - 0.5) * 0.12;
  const size = gun ? 0.42 + 0.5 * Math.sqrt(t) : 0.34 + 0.52 * t, body = 1 - smooth(size * 0.35, size, r);
  const lit = 0.8 + 0.2 * noise(x * 0.35, y * 0.35, 7) - (dx * 0.5 + dy) * 0.1;
  return [...shade(gun ? [0.96, 0.94, 0.88] : [0.84, 0.83, 0.82], lit), body * (gun ? 0.92 * (1 - t) ** 0.8 : 0.62 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.7)];
});
// Two pictures to the right, then two to the left.
export const flash = (frame, density) => paint(14, 10, density, (x, y) => {
  const dx = (frame > 1 ? 14 - x : x) / 14, dy = Math.abs(y - 5) / 5, long = [1, 0.7][frame % 2];
  const flame = (1 - dx / long) * 0.8 - dy * (1.5 - dx) + 0.4 * (noise(x * 0.9, y * 1.4, frame) - 0.4) - Math.max(0, 0.2 - dx) * dy * 9;
  return [...mix(rgb("#ff8a24"), rgb("#fff6c8"), smooth(0.1, 0.45, flame)), smooth(0, 0.16, flame) * smooth(0, 0.06, dx)];
});
