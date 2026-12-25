// Plays a game on a canvas that fills `stage` as far as its shape allows.

import { listen } from "./input.js";

const TICK_MS = 1000 / 60;
// A longer gap between frames means the page was paused, so time is not made up.
const PAUSE_MS = 250;
const FONT = "ui-monospace, Menlo, Consolas, monospace";

// Matches the canvas to the stage and the screen's pixels. True if it changed.
function resize(canvas, stage, [w, h]) {
  const scale = Math.min(stage.clientWidth / w, stage.clientHeight / h);
  const width = Math.round(w * scale * devicePixelRatio);
  const height = Math.round(h * scale * devicePixelRatio);
  if (canvas.width === width && canvas.height === height) return false;
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width / devicePixelRatio}px`;
  canvas.style.height = `${height / devicePixelRatio}px`;
  return true;
}

function drawText(context, { x, y, w, h, text }) {
  context.font = `${h}px ${FONT}`;
  const width = context.measureText(text).width;
  if (width > w) context.font = `${(h * w) / width}px ${FONT}`;
  context.fillText(text, x + w / 2, y + h / 2);
}

function draw(canvas, { size, background, entities }) {
  const context = canvas.getContext("2d");
  context.setTransform(canvas.width / size[0], 0, 0, canvas.height / size[1], 0, 0);
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = background;
  context.fillRect(0, 0, ...size);
  const visible = entities.filter((e) => e.visible);
  for (const e of visible.filter((e) => !e.text)) {
    context.fillStyle = e.color;
    context.fillRect(e.x, e.y, e.w, e.h);
  }
  for (const e of visible.filter((e) => e.text)) {
    context.fillStyle = e.color;
    drawText(context, e);
  }
}

// Runs until the script fails, then calls `onError`. Returns the function that
// sets which on-screen buttons are held.
export function play(game, stage, canvas, onError) {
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
      let changed = resize(canvas, stage, size);
      for (; owed >= TICK_MS; owed -= TICK_MS) {
        const { buttons, pointer } = input.next();
        game.tick(buttons, pointer);
        changed = true;
      }
      if (changed) draw(canvas, game.scene());
      requestAnimationFrame(frame);
    } catch (error) {
      onError(error);
    }
  }
  requestAnimationFrame(frame);
  return input.press;
}
