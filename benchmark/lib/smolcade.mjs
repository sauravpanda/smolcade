// Plays Smolcade games for the hidden checks, and runs the agent's commands.
import { createInterface } from "node:readline";
import { join } from "node:path";
import { run, start } from "./sandbox.mjs";

const root = join(import.meta.dirname, "..");
const driver = join(root, "driver/target/release/smolcade-bench-driver");
const cli = join(root, "../target/release/smolcade");

export function open(folder) {
  const running = new Set();
  async function newGame(seed = 1) {
    const { child, ended, stop } = start(driver, () => [folder, String(seed)], { readable: [folder] });
    running.add(stop);
    child.stdin.on("error", () => {});
    const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
    let failed = null;
    return {
      async play(request) {
        if (failed) return { error: failed };
        child.stdin.write(JSON.stringify(request) + "\n");
        const timer = setTimeout(() => child.kill("SIGKILL"), 30_000);
        const { value } = await lines.next();
        clearTimeout(timer);
        const answer = value ? JSON.parse(value) : { error: `The game stopped (${await ended}).` };
        failed = answer.error ?? null;
        if (answer.screen) answer.screen = request.screen ? paint(answer.screen) : null;
        return answer;
      },
      close() {
        running.delete(stop);
        return stop();
      },
    };
  }
  return { newGame, close: () => Promise.all([...running].map((stop) => stop())) };
}

/** Draws the rectangles as the browser player does. Text counts as a solid box. */
function paint({ size: [width, height], background, entities }) {
  const color = (text) => parseInt(text.slice(1), 16);
  const pixels = Array(width * height).fill(color(background));
  const shown = Object.values(entities).filter((e) => e.visible);
  const fill = (x, y, w, h, c) => {
    for (let py = Math.max(0, Math.round(y)); py < Math.min(height, Math.round(y + h)); py++) {
      for (let px = Math.max(0, Math.round(x)); px < Math.min(width, Math.round(x + w)); px++) pixels[py * width + px] = c;
    }
  };
  for (const e of shown) if (!e.text) fill(e.x, e.y, e.w, e.h, color(e.color));
  for (const e of shown) {
    if (!e.text.trim()) continue;
    const h = Math.min(e.h, e.w / (0.6 * e.text.length));
    const w = 0.6 * h * e.text.length;
    fill(e.x + (e.w - w) / 2, e.y + (e.h - h) / 2, w, h, color(e.color));
  }
  return { size: [width, height], pixels };
}

/** Runs one of the agent's commands. Failures are part of the output. */
export function command(folder, name, args) {
  return run(cli, [name, folder, ...args], { readable: [folder], cwd: folder });
}
