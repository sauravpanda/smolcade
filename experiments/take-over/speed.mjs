// How fast headless Chromium replays, jumps and records. One tab at a time, or they would slow
// each other down.
//
//     node experiments/take-over/speed.mjs
import { loadavg } from "node:os";
import { serve, startChrome } from "./chrome.mjs";
import { record, root } from "./common.mjs";

const server = await serve(root);
const chrome = await startChrome();
try {
  for (const name of ["shooter", "arena"]) {
    const { tape, hash, seed, state } = await record(name, "mouse", 1, 5 * 3600);
    if (name === "arena" && state.person !== 1) throw new Error("The hand did not start a match.");
    const page = await chrome.open(`${server.address}/experiments/take-over/lab.html`, { width: 800, height: 600 });
    await page.until("window.lab");
    const t = await page.run(`lab.speed(${JSON.stringify(name)}, ${JSON.stringify(tape.runs)}, ${seed})`);
    if (page.errors.length) throw new Error(page.errors.join("\n"));
    console.log(`${name}, a game of 5 minutes, as native: ${t.same && t.hash === hash}
  from the start to the end   ${t.fresh.toFixed(0)} ms, with keeping ${t.kept} moments (${t.megabytes.toFixed(0)} MB) ${t.whole.toFixed(0)} ms
  keep one moment             ${t.save.toFixed(2)} ms
  jump, from a kept moment    ${t.jump[0].toFixed(0)} ms in the middle, ${t.jump[1].toFixed(0)} ms at worst
  record one tick             ${(t.recording * 1000).toFixed(2)} microseconds, and every 6th tick ${t.state.toFixed(3)} ms to see if the game is over
  version of the game         ${t.version.toFixed(0)} ms, once`);
    await page.close();
  }
  console.log(`Load of the machine: ${loadavg()[0].toFixed(0)}`);
} finally {
  await chrome.close();
  server.close();
}
