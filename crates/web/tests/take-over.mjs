// Tests the links of "Take over from here": what goes in comes out, and a link from a stranger can
// do nothing but fail. Then plays random games in the browser build, jumps about in them, takes
// over somewhere, and compares the end with the native engine playing the same input.
//
//     cargo build --release
//     WASI_SDK_PATH=/path/to/wasi-sdk crates/web/build.sh
//     node crates/web/tests/take-over.mjs [games]      default 10 of each game
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { GAMES } from "../games.js";
import { loadGame } from "../smolcade.js";
import { Hand, LinkError, MOST_CHARACTERS, MOST_TICKS, pack, sign, Tape, unpack, versionOf } from "../tape.js";

const COUNT = Number(process.argv[2] ?? 10);
const root = fileURLToPath(new URL("../../..", import.meta.url));
const VERSION = "0123456789ab";
const HASH = "00ff00ff12345678";

let state = 7;
const random = (n) => (state = (state * 48271) % 2147483647) % n;

function randomTape(ticks, [wide, high] = [320, 180], start = new Tape()) {
  const hand = new Hand();
  let [buttons, pointer] = [0, null];
  while (start.ticks < ticks) {
    if (random(8) === 0) buttons = random(64);
    if (random(10) === 0) pointer = random(2) ? [random(wide + 1), random(high + 1)] : null;
    else if (pointer && random(3)) pointer = pointer.map((v, i) => Math.max(0, Math.min([wide, high][i], v + random(9) - 4.3)));
    start.add(...hand.next({ buttons, pointer }), 1 + (random(4) === 0 ? random(40) : 0));
  }
  return start.cut(ticks);
}
const fails = (text, reason, words = text) => {
  assert.throws(() => unpack(text, VERSION, [320, 180]), (error) => error instanceof LinkError && error.reason === reason, String(words).slice(0, 80));
};

// ---- Good links

for (let i = 0; i < 300; i++) {
  const tape = randomTape(1 + random(3000));
  const from = random(tape.ticks);
  const turns = [from + random(tape.ticks - from), tape.ticks];
  const seed = i === 0 ? 0xffffffff : random(2 ** 31 - 1);
  const text = pack({ version: VERSION, seed, hash: HASH, tape, from, turns });
  assert.match(text, /^[0-9A-Za-z]+$/);
  assert.deepEqual(unpack(text, VERSION, [320, 180]), { seed, hash: HASH, tape, from, turns });
  // Every place on the tape can be found again.
  const at = random(tape.ticks);
  const next = tape.from(at);
  const all = tape.from(0);
  for (let t = 0; t < at; t++) all();
  assert.equal(next(), all());
}
const still = new Tape();
still.add(0, -1, -1, MOST_TICKS);
const restful = pack({ version: VERSION, seed: 1, hash: HASH, tape: still });
assert.equal(unpack(restful, VERSION).tape.ticks, MOST_TICKS);
console.log(`300 games packed and unpacked. Half an hour of nothing takes ${restful.length} characters.`);

// ---- Broken links

const good = pack({ version: VERSION, seed: 5, hash: HASH, tape: randomTape(1200) });
for (let length = 0; length < good.length; length++) fails(good.slice(0, length), "broken");
for (let i = 0; i < 2000; i++) {
  const at = random(good.length);
  const sign = "0aZ9-_%<\u00e9\u{1f600}"[random(10)];
  if (sign !== good[at]) assert.throws(() => unpack(good.slice(0, at) + sign + good.slice(at + 1), VERSION), LinkError);
}
for (const text of [`${good}0`, good + good, "<img src=x onerror=alert(1)>", "__proto__", " ", "0".repeat(500), "z".repeat(43 * 20), null, undefined, 5, {}]) {
  fails(text, "broken");
}
fails(pack({ version: "0123456789ac", seed: 5, hash: HASH, tape: still }), "version");
// Refused at once, whatever its length.
let began = performance.now();
fails("z".repeat(MOST_CHARACTERS + 1), "broken", "too many characters");
fails("z".repeat(50_000_000), "broken", "far too many characters");
assert.ok(performance.now() - began < 100, "a huge link took long");
// Forged: made by the packer itself, so that the check is right, but with values that no game has.
const forge = (more, tape = still) => pack({ version: VERSION, seed: 1, hash: HASH, tape, ...more });
const tapeOf = (...runs) => runs.reduce((tape, run) => (tape.add(...run), tape), new Tape());
fails(forge({}, tapeOf([0, -1, -1, MOST_TICKS + 1])), "broken", "too many ticks");
fails(forge({}, new Tape()), "broken", "no ticks");
fails(forge({ from: MOST_TICKS + 1 }), "broken", "begins after its end");
fails(forge({ turns: [MOST_TICKS + 1] }), "broken", "taken over after its end");
fails(forge({ turns: Array(51).fill(1) }), "broken", "taken over too often");
fails(forge({}, tapeOf([0, 321, 5, 9])), "broken", "points outside the game");
fails(forge({}, tapeOf([0, 5000, 5, 9])), "broken", "points far outside");
const lying = tapeOf([1, -1, -1, 50]);
lying.ticks = 20;
fails(forge({}, lying), "broken", "a run longer than the game");
// Noise behind a right check: nonsense may be a game, but only a small and correct one.
let [accepted, slowest] = [0, 0];
for (let i = 0; i < 300; i++) {
  const noise = Array.from({ length: random(600) }, () => random(256));
  const text = sign({ version: VERSION, seed: 1, hash: HASH, body: noise });
  began = performance.now();
  try {
    const { tape, from, turns } = unpack(text, VERSION, [320, 180]);
    accepted++;
    assert.ok(tape.ticks <= MOST_TICKS && from <= tape.ticks && turns.every((t) => t >= from && t <= tape.ticks));
    assert.ok(tape.runs.every(([b, x, y, n]) => b >= 0 && b < 64 && x >= -1 && x <= 320 && y >= -1 && y <= 180 && n > 0));
  } catch (error) {
    if (!(error instanceof LinkError)) throw error;
  }
  slowest = Math.max(slowest, performance.now() - began);
}
console.log(`Broken, huge and forged links all failed as they should. ${accepted} of 300 with noise were games; the slowest took ${slowest.toFixed(0)} ms.`);
assert.ok(slowest < 2000);

// ---- The same game as the native engine

const wasm = readFileSync(`${root}target/wasm32-unknown-unknown/web/smolcade_web.wasm`);
const NAMES = ["up", "down", "left", "right", "a", "b"];
const steps = (tape) => tape.runs.map(([buttons, x, y, ticks]) => {
  const held = NAMES.filter((_, i) => buttons & (1 << i));
  if (x >= 0) held.unshift(`@${x},${y}`);
  return `${held.join("+") || "none"}:${ticks}`;
}).join(",");

async function compare(name) {
  const file = (path) => readFileSync(`${root}games/${name}/${path}`, "utf8");
  const load = () => loadGame(wasm, file("game.json"), file("main.lua"), 1n, file);
  const [game, copy] = [await load(), await load()];
  const { size } = game.scene();
  const version = versionOf(wasm, game.sources);
  const play = (player, next, ticks) => {
    for (; ticks > 0; ticks--) {
      const [buttons, x, y] = next();
      player.tick(buttons, x < 0 ? null : [x, y]);
    }
  };
  let different = 0;
  const results = new Set();
  for (let i = 0; i < COUNT; i++) {
    // In Kettle Clash, first choose yourself, then fight. In other games it does no harm.
    const start = tapeOf([0, -1, -1, 1 + random(60)], [4, -1, -1, 4], [0, -1, -1, 4], [16, -1, -1, 4]);
    const recorded = randomTape(300 + random(600), size, start);
    const seed = 1 + random(2 ** 31 - 2);
    copy.restart(BigInt(seed));
    const next = recorded.from(0);
    const middle = 1 + random(recorded.ticks - 1);
    play(copy, next, middle);
    const kept = { tick: middle, moment: copy.save() };
    play(copy, next, recorded.ticks - middle);
    const link = unpack(pack({ version, seed, hash: copy.hash(), tape: recorded }), version, size);
    // The other player: a moment kept by the copy is good for this game too.
    game.restart(BigInt(link.seed));
    play(game, link.tape.from(0), link.tape.ticks);
    assert.equal(game.hash(), link.hash);
    game.restore(kept.moment);
    const taken = kept.tick + random(link.tape.ticks - kept.tick);
    play(game, link.tape.from(kept.tick), taken - kept.tick);
    const tape = randomTape(taken + 100 + random(500), size, link.tape.cut(taken));
    play(game, tape.from(taken), tape.ticks - taken);

    const args = ["sim", `${root}games/${name}`, "--ticks", tape.ticks, "--seed", seed, "--input", steps(tape), "--json"];
    const { stdout } = await promisify(execFile)(`${root}target/release/smolcade`, args.map(String), { maxBuffer: 1 << 26 });
    const { hash } = JSON.parse(stdout);
    results.add(hash);
    if (hash !== game.hash()) different++;
  }
  console.log(`${name}: ${different} of ${COUNT} games that were taken over ended differently (${results.size} distinct results)`);
  if (different) process.exitCode = 1;
}
for (const name of Object.keys(GAMES).filter((name) => GAMES[name].takeOver)) await compare(name);
