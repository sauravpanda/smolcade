// Finds two games that are worth taking over, and prints their links for the engine and the games as
// they are built here: a long game of Shooter, and the narrowest defeat in Kettle Clash.
//
//     node experiments/take-over/examples.mjs [address of play.html]
import { GAMES } from "../../crates/web/games.js";
import { loadGame } from "../../crates/web/smolcade.js";
import { Hand, pack, Tape, versionOf } from "../../crates/web/tape.js";
import { read, record, wasm } from "./common.mjs";

const page = process.argv[2] ?? "http://localhost:8000/crates/web/play.html";
const SEEDS = 24;
const MOST = 100 * 60;

for (const [name, hand, points] of [
  ["shooter", "touch", (state) => state.score],
  ["arena", "touch", (state) => (state.match.winner === 2 ? 120 - state.match.sides[1].health : -1)],
]) {
  const file = read(name);
  const game = await loadGame(wasm, file("game.json"), file("main.lua"), 1n, file);
  let best = { points: -Infinity };
  const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);
  await Promise.all([1, 2, 3].map(async () => {
    for (let seed; (seed = seeds.shift()); ) {
      const { tape: raw } = await record(name, hand, seed, MOST);
      const [next, calm, tape] = [raw.from(0), new Hand(), new Tape()];
      game.restart(BigInt(seed));
      let [from, end] = [0, null];
      while (tape.ticks < MOST && tape.ticks !== end) {
        const [buttons, x, y] = next();
        const now = calm.next({ buttons, pointer: x < 0 ? null : [x, y] });
        tape.add(...now);
        game.tick(now[0], now[1] < 0 ? null : [now[1], now[2]]);
        const state = game.state();
        if (name === "arena" && !from && state.match) from = tape.ticks;
        if (end === null && (name === "arena" ? state.match?.over : state.over)) end = tape.ticks + 90;
      }
      const state = game.state();
      if (tape.ticks !== end || points(state) <= best.points) continue;
      best = { points: points(state), seconds: Math.round((end - from) / 60), seed, address: `${page}?game=${name}#t=${pack({ version: versionOf(wasm, game.sources), seed, hash: game.hash(), tape, from })}` };
    }
  }));
  console.log(`${GAMES[name].title}, seed ${best.seed}: ${best.seconds} s, ${name === "arena" ? `lost with ${120 - best.points} health left on the other side` : `score ${best.points}`}, ${best.address.length} characters\n${best.address}\n`);
}
