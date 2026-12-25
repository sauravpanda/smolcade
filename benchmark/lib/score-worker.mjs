// Scores games in a thread of its own, one after another in the same browser. Only for prove.mjs, which plays only our own games.
import { parentPort } from "node:worker_threads";
import { reuse } from "./phaser.mjs";
import { score } from "./score.mjs";

reuse.on = true;
parentPort.on("message", async (job) => {
  if (!job) {
    await reuse.stop();
    parentPort.close();
    return;
  }
  try {
    parentPort.postMessage({ result: await score(...job) });
  } catch (error) {
    parentPort.postMessage({ error });
  }
});
