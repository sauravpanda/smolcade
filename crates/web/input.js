// Turns keyboard, mouse, touch and on-screen buttons into the input for one tick.

// One bit per button, in the order of the engine's BUTTONS.
export const BITS = { up: 1, down: 2, left: 4, right: 8, a: 16, b: 32 };

// Physical keys, so WASD stays in place on every keyboard layout.
const KEYS = new Map([
  ["ArrowUp", BITS.up], ["KeyW", BITS.up],
  ["ArrowDown", BITS.down], ["KeyS", BITS.down],
  ["ArrowLeft", BITS.left], ["KeyA", BITS.left],
  ["ArrowRight", BITS.right], ["KeyD", BITS.right],
  ["KeyZ", BITS.a], ["Space", BITS.a],
  ["KeyX", BITS.b],
]);

// Dialogs, sliders and buttons of the page need some keys themselves. They say which with
// data-own-keys: "all", or "press" for the keys that press a button.
function isOwnKey({ target, code }) {
  const own = target.closest?.("[data-own-keys]")?.dataset.ownKeys;
  return own === "all" || (own === "press" && (code === "Space" || code === "Enter"));
}

// `toGame` converts a position in the window to game pixels.
export function listen(stage, toGame) {
  const held = new Set();
  let onScreen = 0;
  let pointerId = null;
  let pointer = null;
  // Presses since the last tick, so one that ends before the next tick counts.
  let tapped = 0;
  let touched = null;

  const release = () => {
    held.clear();
    onScreen = 0;
    pointerId = pointer = touched = null;
    tapped = 0;
  };

  window.addEventListener("keydown", (event) => {
    // macOS sends no keyup for keys let go while Command is held.
    if (event.key === "Meta") release();
    const button = KEYS.get(event.code);
    if (!button || isOwnKey(event) || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    tapped |= button;
  });
  window.addEventListener("keyup", (event) => held.delete(event.code));
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", release);

  // The whole stage listens, so a thumb can rest beside the picture. Only the
  // first finger counts. On-screen buttons are outside the stage.
  stage.addEventListener("pointerdown", (event) => {
    if (pointerId !== null || event.button !== 0) return;
    pointerId = event.pointerId;
    stage.setPointerCapture(pointerId);
    pointer = touched = toGame(event.clientX, event.clientY);
  });
  stage.addEventListener("pointermove", (event) => {
    if (event.pointerId === pointerId) pointer = toGame(event.clientX, event.clientY);
  });
  for (const type of ["pointerup", "pointercancel"]) {
    stage.addEventListener(type, (event) => {
      if (event.pointerId === pointerId) pointerId = pointer = null;
    });
  }
  stage.addEventListener("contextmenu", (event) => event.preventDefault());

  return {
    // Sets which on-screen buttons are held.
    press(buttons) {
      tapped |= buttons & ~onScreen;
      onScreen = buttons;
    },
    // Forgets presses that were let go. What is still held counts.
    forget() {
      tapped = 0;
      touched = null;
    },
    next() {
      let buttons = tapped | onScreen;
      for (const code of held) buttons |= KEYS.get(code);
      const input = { buttons, pointer: pointer ?? touched };
      tapped = 0;
      touched = null;
      return input;
    },
  };
}
