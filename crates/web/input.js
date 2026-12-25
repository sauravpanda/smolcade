// Turns keyboard, mouse and touch into the input for one tick.

const UP = 1, DOWN = 2, LEFT = 4, RIGHT = 8, A = 16, B = 32;

// Physical keys, so WASD stays in place on every keyboard layout.
const KEYS = new Map([
  ["ArrowUp", UP], ["KeyW", UP],
  ["ArrowDown", DOWN], ["KeyS", DOWN],
  ["ArrowLeft", LEFT], ["KeyA", LEFT],
  ["ArrowRight", RIGHT], ["KeyD", RIGHT],
  ["KeyZ", A], ["Space", A],
  ["KeyX", B],
]);

// `toGame` converts a position in the window to game pixels.
export function listen(stage, toGame) {
  const held = new Set();
  let pointerId = null;
  let pointer = null;
  // Presses since the last tick, so one that ends before the next tick counts.
  let tapped = 0;
  let touched = null;

  const release = () => {
    held.clear();
    pointerId = pointer = touched = null;
    tapped = 0;
  };

  window.addEventListener("keydown", (event) => {
    // macOS sends no keyup for keys let go while Command is held.
    if (event.key === "Meta") release();
    const button = KEYS.get(event.code);
    if (!button || event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    tapped |= button;
  });
  window.addEventListener("keyup", (event) => held.delete(event.code));
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", release);

  // The whole stage listens, so a thumb can rest beside the picture. Only the
  // first finger counts.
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

  return function next() {
    let buttons = tapped;
    for (const code of held) buttons |= KEYS.get(code);
    const input = { buttons, pointer: pointer ?? touched };
    tapped = 0;
    touched = null;
    return input;
  };
}
