// Plays a game on a canvas that fills `stage` as far as its shape allows.

import { listen } from "./input.js";
import { createRecolorer } from "./recolor.js";
import { drawText } from "./text.js";
import { createRenderer, largestTexture } from "./webgl.js";

const TICK_MS = 1000 / 60;
// A longer gap between frames means the page was paused, so time is not made up.
const PAUSE_MS = 250;
// Pixel art looks best at a whole number of screen pixels for each of its own, but not
// if that leaves more than this share of the space empty.
const MOST_EMPTY = 0.2;

// Loads what game.json says about drawing. `imageUrl` turns a file name into an address.
// Without an image a game still runs the same, and shows rectangles for its sprites.
export async function loadArt({ image, sprites = {}, font = "mono", pixelated = false }, imageUrl) {
  const named = Object.entries(sprites).map(([name, sprite]) => [name, { ...sprite, image: sprite.image || image }]);
  const files = new Set(named.map(([, sprite]) => sprite.image));
  const loadSheets = async () => {
    const sheets = new Map();
    await Promise.all([...files].map(async (file) => {
      try {
        const response = await fetch(imageUrl(file));
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        sheets.set(file, await createImageBitmap(await response.blob()));
      } catch (error) {
        console.error(`Could not load ${file}, so its sprites show as rectangles.`, error);
      }
    }));
    return sheets;
  };
  const sheets = await loadSheets();
  const sizes = [...sheets.values()].flatMap(({ width, height }) => [width, height]);
  const webgl = named.some(([, sprite]) => sprite.recolor) && largestTexture() >= Math.max(1, ...sizes);
  return { font, pixelated, sprites: Object.fromEntries(named), sheets, loadSheets, webgl, tiles: new Map() };
}

// Matches the canvas to the stage and the screen's pixels. True if it changed.
function resize(canvas, stage, [w, h], pixelated) {
  let scale = Math.min(stage.clientWidth / w, stage.clientHeight / h) * devicePixelRatio;
  const whole = Math.floor(scale);
  if (pixelated && whole >= scale * (1 - MOST_EMPTY)) scale = whole;
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  if (canvas.width === width && canvas.height === height) return false;
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width / devicePixelRatio}px`;
  canvas.style.height = `${height / devicePixelRatio}px`;
  return true;
}

// Where a frame of a sprite is in the image.
function source({ at, size, columns }, frame) {
  const perRow = columns || Infinity;
  const row = Math.floor(frame / perRow);
  return [at[0] + (frame - (row && row * perRow)) * size[0], at[1] + row * size[1], ...size];
}

// Fills the entity with copies. A pattern leaves no lines between them.
function drawTiles(context, art, sprite, { x, y, w, h, sprite: name, frame = 0 }, nudge) {
  const key = `${name} ${frame}`;
  if (!art.tiles.has(key)) {
    const tile = new OffscreenCanvas(...sprite.size);
    tile.getContext("2d").drawImage(art.sheets.get(sprite.image), ...source(sprite, frame), 0, 0, ...sprite.size);
    art.tiles.set(key, context.createPattern(tile, "repeat"));
  }
  const pattern = art.tiles.get(key);
  const scale = [sprite.tile[0] / sprite.size[0], sprite.tile[1] / sprite.size[1]];
  pattern.setTransform(new DOMMatrix().translate(x + nudge, y + nudge).scale(...scale));
  context.fillStyle = pattern;
  context.fillRect(x, y, w, h);
}

// The nearest whole screen pixels. Between them, the edges of sharp pictures would blur.
function toPixels(scale, { x, y, w, h }) {
  return [x, y, w, h].map((value) => Math.round(value * scale) / scale);
}

// The still pictures of which any part can show. The engine does this for entities. Drawing on
// whole pixels may move an edge by up to one.
function onScreenNow(landscape, { x, y, zoom }, [w, h]) {
  const [left, top, right, bottom] = [x - 1 / zoom, y - 1 / zoom, x + (w + 1) / zoom, y + (h + 1) / zoom];
  return landscape.filter((p) => p.x < right && p.x + p.w > left && p.y < bottom && p.y + p.h > top);
}

export function draw(canvas, art, { size, background, camera, entities, landscape = [] }) {
  const pictures = onScreenNow(landscape, camera, size).concat(entities);
  const scale = [canvas.width / size[0], canvas.height / size[1]];
  const onScreen = () => context.setTransform(scale[0], 0, 0, scale[1], 0, 0);
  // The world moves by whole screen pixels if the art is sharp, all of it by the same
  // number. If each entity were rounded for itself, neighbours would wobble.
  const zoomed = scale.map((s) => s * camera.zoom);
  const offset = [camera.x * zoomed[0], camera.y * zoomed[1]];
  const [left, top] = art.pixelated ? offset.map(Math.round) : offset;
  // At sizes such as 1.5, the middle of a screen pixel can fall right between two pixels of
  // the image. Rounding would then pick another one as the camera moves.
  const nudge = art.pixelated && (left !== 0 || top !== 0) ? 0.01 : 0;
  if (art.webgl) {
    art.renderer ??= createRenderer(canvas, art, () => {
      const { sheets } = art;
      art.sheets = null;
      // A second time only if the chip has lost them.
      return sheets ?? art.loadSheets();
    });
    const world = { scale: zoomed, left, top };
    const screen = { scale, left: 0, top: 0 };
    if (art.renderer) return art.renderer.draw(background, pictures, art.sprites, source, { world, screen, nudge });
    art.webgl = false;
  }
  const context = canvas.getContext("2d");
  onScreen();
  // Every time, because a new canvas size sets it back.
  context.imageSmoothingEnabled = !art.pixelated;
  context.fillStyle = background;
  context.fillRect(0, 0, ...size);
  // They come in the order in which they cover each other: the landscape, the world, then
  // what is fixed.
  context.setTransform(zoomed[0], 0, 0, zoomed[1], -left, -top);
  let pixels = zoomed[0];
  let inWorld = true;
  for (const e of pictures) {
    if (inWorld && e.fixed) {
      inWorld = false;
      onScreen();
      pixels = scale[0];
    }
    context.fillStyle = e.color;
    const named = e.sprite && art.sprites[e.sprite];
    const sprite = named && art.sheets.has(named.image) && named;
    if (e.text) drawText(context, art.font, e);
    else if (!sprite) context.fillRect(e.x, e.y, e.w, e.h);
    else if (sprite.tile) drawTiles(context, art, sprite, e, nudge);
    else if (e.w > 0 && e.h > 0) {
      const place = art.pixelated ? toPixels(pixels, e) : [e.x, e.y, e.w, e.h];
      let image = art.sheets.get(sprite.image);
      let [x, y, ...part] = source(sprite, e.frame ?? 0);
      if (sprite.recolor) {
        art.recolor ??= createRecolorer();
        const key = `${e.sprite} ${e.frame ?? 0} ${e.color}`;
        [image, x, y] = [art.recolor(key, image, [x, y, ...part], e.color), 0, 0];
      }
      context.drawImage(image, x + nudge, y + nudge, ...part, ...place);
    }
  }
}

// Runs until the script fails, then calls `onError`. Returns the function that
// sets which on-screen buttons are held. With a `guide` (see takeover.js), that one runs the
// game: `run` gets the ticks that are due and the input, and returns whether anything changed.
export function play(game, art, stage, canvas, onError, guide = null) {
  const { size } = game.scene();
  const clamp = (value, max) => Math.max(0, Math.min(max, value));
  const input = listen(stage, (clientX, clientY) => {
    const box = canvas.getBoundingClientRect();
    return [
      clamp(((clientX - box.left) / box.width) * size[0], size[0]),
      clamp(((clientY - box.top) / box.height) * size[1], size[1]),
    ];
  });

  let last = null;
  let owed = 0;
  const pause = () => (last = null);
  document.addEventListener("visibilitychange", pause);

  function frame(now) {
    try {
      if (last === null || now - last > PAUSE_MS) {
        // One tick right away, because scripts often fill in their text in the
        // first one. The half keeps a 60 Hz screen at one tick per frame even
        // though frame times wobble.
        owed = TICK_MS * 1.5;
      } else {
        owed += now - last;
      }
      last = now;
      let changed = resize(canvas, stage, size, art.pixelated);
      let due = 0;
      for (; owed >= TICK_MS; owed -= TICK_MS) due++;
      if (guide) changed = guide.run(due, input) || changed;
      else for (; due > 0; due--) {
        const { buttons, pointer } = input.next();
        game.tick(buttons, pointer);
        changed = true;
      }
      if (changed) draw(canvas, art, game.scene());
      requestAnimationFrame(frame);
    } catch (error) {
      onError(error);
    }
  }
  requestAnimationFrame(frame);
  return input.press;
}
