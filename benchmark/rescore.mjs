// Scores the games of a run again, after a check was corrected. Calls no model.
//
//     node rescore.mjs pilot-2
//
// The first results stay as they are. The new ones go into rescored.json and
// rescored.md, and `node select.mjs` then uses them.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { report } from "./lib/report.mjs";
import { score } from "./lib/score.mjs";

const base = join(import.meta.dirname, "runs", process.argv[2]);
const run = JSON.parse(readFileSync(join(base, "results.json"), "utf8"));
const attempts = readdirSync(base).sort().filter((name) => existsSync(join(base, name, "result.json")));
const before = attempts.map((name) => JSON.parse(readFileSync(join(base, name, "result.json"), "utf8")));
const results = [];
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (next < attempts.length) {
    const n = next++, old = before[n];
    results[n] = { ...old, ...(await score(old.game, old.engine, join(base, attempts[n], "work"))) };
    if (results[n].success === old.success) continue;
    const failed = results[n].checks.filter((c) => !c.passed).map((c) => `\n    ${c.name}: ${c.why}`);
    console.log(`${attempts[n]}: ${old.success ? "passed" : "failed"} before, ${old.success ? "fails" : "passes"} now${failed.join("")}`);
  }
}));
writeFileSync(join(base, "rescored.json"), JSON.stringify({ ...run, results }, null, 1));
writeFileSync(join(base, "rescored.md"), report(results, run.planned));
console.log(`\n${before.filter((r) => r.success).length} of ${results.length} attempts succeeded before, ${results.filter((r) => r.success).length} now.`);
