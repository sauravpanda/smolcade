// On-screen buttons for touch: a direction pad and action buttons. Each finger
// is followed on its own, so several can be held at once.

import { BITS } from "./input.js";

const ARROWS = { up: "\u2191", down: "\u2193", left: "\u2190", right: "\u2192" };
// How far from the middle of the pad a finger has to be, where 1 is its edge.
const DEAD_ZONE = 0.2;
// Between two directions, both count. This makes all eight equally wide.
const DIAGONAL = Math.tan(Math.PI / 8);

function makeButton(name, text, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.button = name;
  button.textContent = text;
  button.setAttribute("aria-label", label);
  // A keyboard has its own keys for the game, so Tab skips these.
  button.tabIndex = -1;
  return button;
}

// The directions that a finger at x, y on the pad holds.
function directions(pad, names, x, y) {
  const box = pad.getBoundingClientRect();
  let dx = (x - box.left) / (box.width / 2) - 1;
  let dy = (y - box.top) / (box.height / 2) - 1;
  // A pad with one axis only looks at that axis.
  if (!names.includes("up") && !names.includes("down")) dy = 0;
  if (!names.includes("left") && !names.includes("right")) dx = 0;
  if (Math.hypot(dx, dy) < DEAD_ZONE) return 0;
  let bits = 0;
  if (Math.abs(dx) > Math.abs(dy) * DIAGONAL) bits |= dx < 0 ? BITS.left : BITS.right;
  if (Math.abs(dy) > Math.abs(dx) * DIAGONAL) bits |= dy < 0 ? BITS.up : BITS.down;
  return names.reduce((allowed, name) => allowed | BITS[name], 0) & bits;
}

// Fills the elements `pad` and `actions`, and calls `press` with every button
// held on the screen whenever that changes. Returns a function that marks the buttons that a
// replay holds.
export function addButtons({ pad, actions }, game, press) {
  const fingers = new Map();
  const all = [];

  const update = () => {
    let held = 0;
    for (const bits of fingers.values()) held |= bits;
    for (const button of all) {
      button.classList.toggle("held", (held & BITS[button.dataset.button]) !== 0);
    }
    press(held);
  };

  // `bitsAt` says what a finger on `element` holds.
  const follow = (element, bitsAt) => {
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      element.setPointerCapture(event.pointerId);
      fingers.set(event.pointerId, bitsAt(event));
      update();
    });
    element.addEventListener("pointermove", (event) => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, bitsAt(event));
      update();
    });
    for (const type of ["pointerup", "pointercancel"]) {
      element.addEventListener(type, (event) => {
        if (fingers.delete(event.pointerId)) update();
      });
    }
    element.addEventListener("contextmenu", (event) => event.preventDefault());
  };

  // A screen reader clicks a button without touching it. That is a short press.
  const onClick = (event) => {
    const button = event.target.closest("button");
    if (!button || event.detail !== 0) return;
    fingers.set("click", BITS[button.dataset.button]);
    update();
    fingers.delete("click");
    update();
  };

  for (const name of game.pad) {
    all.push(makeButton(name, ARROWS[name], name[0].toUpperCase() + name.slice(1)));
  }
  pad.append(...all);
  pad.classList.toggle("sideways", !game.pad.includes("up") && !game.pad.includes("down"));
  follow(pad, (event) => directions(pad, game.pad, event.clientX, event.clientY));
  pad.addEventListener("click", onClick);

  for (const [name, label] of game.actions) {
    const button = makeButton(name, label, label);
    follow(button, () => BITS[name]);
    actions.append(button);
    all.push(button);
  }
  actions.addEventListener("click", onClick);

  const releaseAll = () => {
    fingers.clear();
    update();
  };
  window.addEventListener("blur", releaseAll);
  document.addEventListener("visibilitychange", releaseAll);

  // Phones and tablets show the buttons at once, other devices on a first touch.
  const show = () => {
    pad.hidden = game.pad.length === 0;
    actions.hidden = game.actions.length === 0;
  };
  if (matchMedia("(pointer: coarse)").matches) show();
  else {
    const onTouch = (event) => {
      if (event.pointerType !== "touch") return;
      window.removeEventListener("pointerdown", onTouch);
      show();
    };
    window.addEventListener("pointerdown", onTouch);
  }

  return (bits) => {
    for (const button of all) button.classList.toggle("shown", (bits & BITS[button.dataset.button]) !== 0);
  };
}
