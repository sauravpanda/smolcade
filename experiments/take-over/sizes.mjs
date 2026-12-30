// How long links get, for games of 1 to 5 minutes. Needs target/release/smolcade.
//
//     node experiments/take-over/sizes.mjs [seeds]       default 10. At most 3 games at once
import { deflateRawSync } from "node:zlib";
import { Hand, pack, Tape, unpack } from "../../crates/web/tape.js";
import { record } from "./common.mjs";

const SEEDS = Number(process.argv[2] ?? 10);
const MINUTES = [1, 2, 3, 5];
const VERSION = "0123456789ab";
const rows = new Map();
const jobs = [];
for (const game of ["arena", "shooter"]) for (const hand of ["keys", "touch", "mouse"]) {
  rows.set(`${game}, ${hand}`, MINUTES.map(() => ({ lengths: [], zipped: [] })));
  for (let seed = 1; seed <= SEEDS; seed++) jobs.push({ game, hand, seed });
}

// As the player's page records it.
function throughHand(tape) {
  const [calm, hand, next] = [new Tape(), new Hand(), tape.from(0)];
  for (let i = 0; i < tape.ticks; i++) {
    const [buttons, x, y] = next();
    calm.add(...hand.next({ buttons, pointer: x < 0 ? null : [x, y] }));
  }
  return calm;
}

let packing = 0;
await Promise.all([1, 2, 3].map(async () => {
  for (let job; (job = jobs.shift()); ) {
    // Played once for the longest time. A shorter game is its beginning.
    const { tape: whole, hash } = await record(job.game, job.hand, job.seed, MINUTES.at(-1) * 3600);
    const calm = throughHand(whole);
    MINUTES.forEach((minutes, i) => {
      const tape = calm.cut(minutes * 3600);
      const began = performance.now();
      const text = pack({ version: VERSION, seed: job.seed, hash, tape });
      packing = Math.max(packing, performance.now() - began);
      if (JSON.stringify(unpack(text, VERSION).tape.runs) !== JSON.stringify(tape.runs)) throw new Error("not the same");
      const cell = rows.get(`${job.game}, ${job.hand}`)[i];
      cell.lengths.push(text.length);
      // For comparison: the same runs as plain bytes, packed as in a zip file, in base64.
      const plain = tape.runs.flatMap(([b, x, y, n]) => [b, (x + 1) & 255, (x + 1) >> 8, (y + 1) & 255, (y + 1) >> 8, n & 255, n >> 8]);
      cell.zipped.push(Math.ceil(((deflateRawSync(Buffer.from(plain), { level: 9 }).length + 23) * 4) / 3));
    });
  }
}));

const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
console.log(`Characters after the #: middle of ${SEEDS} games (shortest to longest; middle as a zip in base64)`);
for (const [name, cells] of rows) {
  console.log(name.padEnd(16), cells.map(({ lengths, zipped }, i) =>
    `${MINUTES[i]} min: ${middle(lengths)} (${Math.min(...lengths)} to ${Math.max(...lengths)}; ${middle(zipped)})`).join("   "));
}
console.log(`Packing took at most ${packing.toFixed(0)} ms.`);
