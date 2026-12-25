// Turns results into a short table that needs no statistics to read.
import { difference, judge, rateRange, resampledRange } from "./stats.mjs";

const percent = (v) => `${Math.round(v * 100)}%`;
const points = (v) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}`;
const thousands = (v) => `${Math.round(v / 1000)}k`;
const mean = (rows, key) => rows.reduce((sum, r) => sum + r[key], 0) / rows.length;
const wins = (rows) => rows.filter((r) => r.success).length;
const row = (name, cells) => `| ${name} | ${cells.join(" | ")} |`;

export function report(results, planned = results.length) {
  const engines = ["smolcade", "phaser"].map((engine) => results.filter((r) => r.engine === engine));
  const games = [...new Set(results.map((r) => r.game))].sort();
  const verdict = judge(results);
  const lines = [
    "# Results", "",
    `${results.length} of ${planned} attempts finished.`, "",
    "| | Smolcade | Phaser |", "|---|---|---|",
    row("Games that passed every check", engines.map((r) => `${wins(r)} of ${r.length} (${percent(wins(r) / r.length)})`)),
    row("95% range", engines.map((r) => rateRange(wins(r), r.length).map(percent).join(" to "))),
    row("Tokens per attempt", engines.map((r) => thousands(mean(r, "tokens")))),
    row("Fixes per attempt", engines.map((r) => mean(r, "fixes").toFixed(1))),
    ...[...new Set(results.map((r) => r.ending))].filter((e) => e !== "finished").sort().map((ending) =>
      row(`Ended by: ${ending}`, engines.map((r) => r.filter((a) => a.ending === ending).length))),
    row("Stopped by a limit", engines.map((r) => r.filter((a) => /limit|too long/.test(a.ending)).length)),
    row("Cost per attempt at API prices", engines.map((r) => `$${mean(r, "dollars").toFixed(4)}`)),
    "",
    `- **Success:** Smolcade minus Phaser is ${points(verdict.gap)} percentage points (95% range: ${verdict.gapRange.map(points).join(" to ")}).`,
  ];
  const enough = planned >= games.length * 2 * 10; // ranges by resampling need several runs per game
  if (games.length > 1 && enough) {
    const range = resampledRange(results, difference, { games: true });
    lines.push(`- **Other games like these:** the difference could be ${range.map(points).join(" to ")}.`);
  }
  lines.push(
    `- **Tokens:** Smolcade used ${percent(verdict.ratio)} of Phaser's tokens${enough ? ` (95% range: ${verdict.ratioRange.map(percent).join(" to ")})` : ""}.`,
    "",
    results.length < planned ? "**No verdict yet: the run is not complete.**"
      : !enough ? "**No verdict: that needs at least 10 runs per game.**"
      : verdict.better ? "**The claim holds: at least 20 points more success.**"
      : verdict.cheaper ? "**The claim holds: equal success with at most half the tokens.**"
      : "**The claim is not shown. The design should change before features are added.**",
    "", "| Game | Smolcade | Phaser |", "|---|---|---|",
  );
  for (const game of games) {
    lines.push(row(game, engines.map((rows) => {
      const mine = rows.filter((r) => r.game === game);
      return mine.length ? `${wins(mine)} of ${mine.length}, ${thousands(mean(mine, "tokens"))} tokens` : "-";
    })));
  }
  return lines.join("\n") + "\n";
}
