// Lets the rival's code play both sides of Smolony, each with its own plan.
//
//     cargo build --release
//     node experiments/smolony/duel.mjs "first_wave = 4, peace = 180 * 60" "guns = 0" [seeds] [--from seed]
//
// A plan is Lua, with only what differs from PLAN in games/smolony/rival.lua. "" is PLAN itself. Each seed is
// played twice, so that each plan has each side once. A simulated player cannot change a plan, because it only
// sees a copy of the game. So this makes a copy of the game folder that sets both plans when a match begins.
import { execFile } from "node:child_process";
import { appendFileSync, cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const AT_ONCE = Number(process.env.AT_ONCE ?? 3);
const LONGEST = 21 * 60 * 60; // a match ends at 20:00
const root = fileURLToPath(new URL("../..", import.meta.url));
const run = promisify(execFile);

// Makes a copy of the game in `folder` where the blue side plays by one plan and the red side by the other.
export function makeGame(folder, blue, red) {
  cpSync(`${root}games/smolony`, folder, { recursive: true });
  appendFileSync(join(folder, "main.lua"), `
local update_game = update
function update()
  local before = state.phase
  update_game()
  if before ~= "playing" and state.phase == "playing" then
    local plan = { ${blue} }
    plan.pack = plan.pack or Rules.PACK_ORDER[random(#Rules.PACK_ORDER)] -- the key took the first
    Rival.set_plan(PLAYER, plan, true)
    Rival.set_plan(RIVAL, { ${red} })
  end
end
`);
}

// Plays one match. Returns the state at its end: `winner` is 1 for blue and 2 for red.
export async function playMatch(folder, seed) {
  // Waiting on the title screen draws random numbers. The key begins the match.
  const args = ["sim", folder, "--input", `none:2,a:2,none:${LONGEST}`, "--ticks", String(LONGEST), "--seed", String(seed), "--json"];
  const { stdout } = await run(`${root}target/release/smolcade`, args, { maxBuffer: 1 << 28 });
  return JSON.parse(stdout).state;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const words = process.argv.slice(2);
  const from = words.includes("--from") ? Number(words.splice(words.indexOf("--from"), 2)[1]) : 1;
  const [first = "", second = "", seeds = "10"] = words;
  const folder = mkdtempSync(join(tmpdir(), "smolony-"));
  try {
    makeGame(join(folder, "1"), first, second);
    makeGame(join(folder, "2"), second, first);
    const jobs = [];
    for (let seed = from; seed < from + Number(seeds); seed++) jobs.push([1, seed], [2, seed]);
    const all = jobs.length;
    let won = 0;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      for (let job; (job = jobs.shift()); ) {
        const [side, seed] = job;
        const state = await playMatch(join(folder, String(side)), seed);
        if (state.phase !== "over") throw new Error(`Seed ${seed} was not over.`);
        won += state.winner === side;
        console.log(`seed ${seed}, first plan is ${side === 1 ? "blue" : "red"}: ${state.winner === side ? "won" : "lost"} at ${Math.floor(state.tick / 3600)}:${String(Math.floor(state.tick / 60) % 60).padStart(2, "0")}`);
      }
    }));
    console.log(`the first plan won ${won} of ${all} (${Math.round((100 * won) / all)}%)`);
  } finally {
    rmSync(folder, { recursive: true });
  }
}
