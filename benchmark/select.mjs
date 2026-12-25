// Picks the games for the full run from a pilot, by the rule in README.md.
//
//     node select.mjs pilot-2
//
// It looks only at both engines added together. It never shows or uses the
// difference between them, or the tokens.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const WANTED = 10;
const RUNS = 3; // per game and engine

/** Takes [{ game, success }], six per game. */
export function select(results) {
  const games = Object.entries(Object.groupBy(results, (r) => r.game)).map(([game, rows]) => {
    if (rows.length !== 2 * RUNS) throw new Error(`${game} has ${rows.length} attempts, not ${2 * RUNS}.`);
    return { game, passed: rows.filter((r) => r.success).length };
  });
  // Closest to half first, then by name.
  const order = (a, b) => Math.abs(a.passed - RUNS) - Math.abs(b.passed - RUNS) || (a.game < b.game ? -1 : 1);
  const fitting = games.filter((g) => g.passed >= 2 && g.passed <= 5).sort(order);
  return { games, fitting, chosen: fitting.slice(0, WANTED).map((g) => g.game) };
}

if (process.argv[1] === import.meta.filename) {
  const [first, again] = ["results.json", "rescored.json"].map((name) => join(import.meta.dirname, "runs", process.argv[2], name));
  const file = existsSync(again) ? again : first;
  if (file === again) console.log("The games as scored again with corrected checks.");
  const { games, fitting, chosen } = select(JSON.parse(readFileSync(file, "utf8")).results);
  const total = games.reduce((sum, g) => sum + g.passed, 0);
  console.log(`Both engines together: ${total} of ${games.length * 2 * RUNS} attempts succeeded.\n`);
  for (const { game, passed } of games.sort((a, b) => a.passed - b.passed || (a.game < b.game ? -1 : 1))) {
    console.log(`${game.padEnd(12)}${passed} of ${2 * RUNS}  ${chosen.includes(game) ? "chosen" : fitting.some((g) => g.game === game) ? "fits, not needed" : "does not fit"}`);
  }
  if (chosen.length < WANTED) console.log(`\nOnly ${chosen.length} of the ${WANTED} games needed fit the rule.`);
}
