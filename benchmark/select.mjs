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
const [LOW, HIGH] = [0.25, 0.85]; // the fallback: how often all games together may succeed

/** Takes [{ game, success }], six per game. */
export function select(results) {
  const games = Object.entries(Object.groupBy(results, (r) => r.game)).map(([game, rows]) => {
    if (rows.length !== 2 * RUNS) throw new Error(`${game} has ${rows.length} attempts, not ${2 * RUNS}.`);
    return { game, passed: rows.filter((r) => r.success).length };
  });
  // Closest to half first, then by name.
  const order = (a, b) => Math.abs(a.passed - RUNS) - Math.abs(b.passed - RUNS) || (a.game < b.game ? -1 : 1);
  const fitting = games.filter((g) => g.passed >= 2 && g.passed <= 5).sort(order);
  const rate = games.reduce((sum, g) => sum + g.passed, 0) / (games.length * 2 * RUNS);
  const rule = fitting.length >= WANTED ? "best" : rate >= LOW && rate <= HIGH ? "all" : "none";
  const chosen = { best: fitting.slice(0, WANTED), all: games, none: [] }[rule].map((g) => g.game);
  return { games, fitting, rate, rule, chosen };
}

if (process.argv[1] === import.meta.filename) {
  const [first, again] = ["results.json", "rescored.json"].map((name) => join(import.meta.dirname, "runs", process.argv[2], name));
  const file = existsSync(again) ? again : first;
  if (file === again) console.log("The games as scored again with corrected checks.");
  const { games, fitting, rate, rule, chosen } = select(JSON.parse(readFileSync(file, "utf8")).results);
  const total = games.reduce((sum, g) => sum + g.passed, 0);
  console.log(`Both engines together: ${total} of ${games.length * 2 * RUNS} attempts succeeded.\n`);
  for (const { game, passed } of games.sort((a, b) => a.passed - b.passed || (a.game < b.game ? -1 : 1))) {
    console.log(`${game.padEnd(12)}${passed} of ${2 * RUNS}  ${fitting.some((g) => g.game === game) ? "fits" : "does not fit"}`);
  }
  const percent = (v) => `${Math.round(v * 1000) / 10}%`;
  console.log(`\n${fitting.length} games fit the first rule, which needs ${WANTED}.`);
  console.log({
    best: `The first rule holds. The ${WANTED} closest to half are used:`,
    all: `The fallback holds, because ${percent(rate)} is from ${percent(LOW)} to ${percent(HIGH)}. All ${games.length} games are used:`,
    none: `The fallback does not hold either, because ${percent(rate)} is not from ${percent(LOW)} to ${percent(HIGH)}. No full run.`,
  }[rule]);
  if (chosen.length) console.log(chosen.join(","));
}
