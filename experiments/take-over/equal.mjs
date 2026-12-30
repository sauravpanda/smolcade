// Plays random games through the real guide of the player in headless Chromium: play, send, open the
// link, jump about, take over, play, send. Then the native engine plays what the last link holds,
// and the final hashes are compared.
//
//     node experiments/take-over/equal.mjs [games]      default 120 of each
import { unpack } from "../../crates/web/tape.js";
import { serve, startChrome } from "./chrome.mjs";
import { native, root, toSteps } from "./common.mjs";

const COUNT = Number(process.argv[2] ?? 120);
// Kettle Clash is slower, so it gets two tabs.
const JOBS = [["shooter", COUNT, 11], ["arena", Math.ceil(COUNT / 2), 22], ["arena", Math.floor(COUNT / 2), 33]];
const server = await serve(root);
const chrome = await startChrome();
try {
  const found = { shooter: [], arena: [] };
  await Promise.all(JOBS.map(async ([name, count, seed]) => {
    const page = await chrome.open(`${server.address}/experiments/take-over/lab.html`, { width: 800, height: 600 });
    await page.until("window.lab");
    const began = performance.now();
    const links = await page.run(`lab.equal(${JSON.stringify(name)}, ${count}, ${seed})`);
    if (page.errors.length) throw new Error(page.errors.join("\n"));
    console.log(`${name}: ${count} games played in Chromium in ${((performance.now() - began) / 1000).toFixed(0)} s`);
    for (const { code, version } of links) {
      const { seed, tape, hash, turns } = unpack(code, version);
      const { hash: wanted } = await native(name, ["--seed", seed, "--ticks", tape.ticks, "--input", toSteps(tape)]);
      found[name].push({ same: hash === wanted, hash, taken: turns.length });
    }
  }));
  for (const [name, games] of Object.entries(found)) {
    const same = games.filter((game) => game.same).length;
    console.log(`${name}: ${same} of ${games.length} equal the native game (${new Set(games.map(({ hash }) => hash)).size} distinct; ${games.filter(({ taken }) => taken).length} with a takeover in the link)`);
    if (same < games.length) process.exitCode = 1;
  }
} finally {
  await chrome.close();
  server.close();
}
