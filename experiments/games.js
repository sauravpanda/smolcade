// The games used to compare builds. Works in a browser and in Node.

// Repeatable random numbers, so every browser plays the same games.
let state = 1;
const random = (n) => (state = (state * 48271) % 2147483647) % n;

const key = () => ["none", "up", "down"][random(3)];
const touch = () =>
  random(4) === 0 ? "none" : `@${random(3201) / 10},${random(18001) / 100}`;

// What the on-screen buttons of a game can send, with a finger on the game too.
const PADS = ["none", "left", "right", "up", "left+up", "right+up"];
const button = () => PADS[random(6)] + ["", "+a"][random(2)];
const buttonAndTouch = () =>
  random(3) === 0 ? `${button()}+@${random(3201) / 10},${random(18001) / 100}` : button();

// Taps and drags all over Smolony's larger screen, half of them on its buttons.
const tapOrDrag = () => {
  if (random(3) === 0) return "none";
  return `@${random(6401) / 10},${random(2) === 0 ? 340 : 16 + random(2900) / 10}`;
};

// Mostly down, so that Underknock gets deep, with its two buttons and a thumb that slides.
const digging = () => {
  const held = random(3) === 0 ? `@${random(3601) / 10},${random(4801) / 10}` : ["down", "down", "down", "left", "right", "up"][random(6)];
  return held + ["", "", "", "+a", "+b"][random(5)];
};

// One game holds each thing in `steps` for a number of ticks, then nothing.
const make = (kind, folder, count, ticks, held) =>
  Array.from({ length: count }, (_, i) => ({
    kind,
    folder,
    ticks,
    seed: i + 1,
    steps: Array.from({ length: 60 }, () => [held(), 1 + random(90)]),
  }));

export const GAMES = [
  ...make("Pong by keyboard", "games/pong", 200, 5000, key),
  ...make("Pong by touch", "games/pong", 100, 5000, touch),
  ...make("Maths script", "experiments/maths", 100, 1000, key),
  ...make("Platformer by buttons", "games/platformer", 50, 2000, button),
  ...make("Shooter by buttons and touch", "games/shooter", 50, 2000, buttonAndTouch),
  // The first tap picks a pack and starts the match.
  ...make("Smolony by touch", "games/smolony", 20, 12000, tapOrDrag)
    .map((game) => ({ ...game, steps: [["@320,180", 5], ["none", 5], ...game.steps] })),
  ...make("Smolony by touch", "games/smolony", 20, 12000, tapOrDrag),
  ...make("Underknock by keys and touch", "games/underknock", 20, 6000, digging),
];

const BITS = { none: 0, up: 1, down: 2, left: 4, right: 8, a: 16, b: 32 };

// Turns "left+a+@20,30" into the arguments of `tick`.
function parse(held) {
  let buttons = 0;
  let pointer = null;
  for (const part of held.split("+")) {
    if (part[0] === "@") pointer = part.slice(1).split(",").map(Number);
    else buttons |= BITS[part];
  }
  return [buttons, pointer];
}

// Plays one game in the browser build and returns its state hash.
// `readFile` gets a path such as games/pong/units.lua, for games with several files.
export async function playGame(loadGame, wasm, files, readFile, { folder, ticks, seed, steps }) {
  const game = await loadGame(wasm, ...files[folder], BigInt(seed), (file) => readFile(`${folder}/${file}`));
  const inputs = steps.flatMap(([held, count]) => Array(count).fill(parse(held)));
  for (let t = 0; t < ticks; t++) game.tick(...(inputs[t] ?? [0, null]));
  return game.hash();
}
