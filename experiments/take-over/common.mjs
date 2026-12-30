// Shared by the scripts in this folder: recordings made by the native engine, as tapes.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Tape } from "../../crates/web/tape.js";

export const root = fileURLToPath(new URL("../..", import.meta.url));
const run = promisify(execFile);
const NAMES = ["up", "down", "left", "right", "a", "b"];

export const wasm = readFileSync(`${root}target/wasm32-unknown-unknown/web/smolcade_web.wasm`);
export const read = (game) => (file) => readFileSync(`${root}games/${game}/${file}`, "utf8");

// "@160,90+a:10,none:5" as a tape.
export function toTape(text) {
  const tape = new Tape();
  for (const [, held, ticks] of text.matchAll(/([^:]+):(\d+),?/g)) {
    let [buttons, x, y] = [0, -1, -1];
    for (const part of held.split("+")) {
      if (part.startsWith("@")) [x, y] = part.slice(1).split(",").map(Number);
      else if (part !== "none") buttons |= 1 << NAMES.indexOf(part);
    }
    tape.add(buttons, x, y, Number(ticks));
  }
  return tape;
}

export const toSteps = (tape) =>
  tape.runs.map(([buttons, x, y, ticks]) => {
    const held = NAMES.filter((_, i) => buttons & (1 << i));
    if (x >= 0) held.unshift(`@${x},${y}`);
    return `${held.join("+") || "none"}:${ticks}`;
  }).join(",");

// Runs `smolcade sim` and returns its report.
export async function native(game, args) {
  const { stdout } = await run(`${root}target/release/smolcade`, ["sim", `${root}games/${game}`, "--json", ...args.map(String)], { maxBuffer: 1 << 28 });
  return JSON.parse(stdout);
}

export async function record(game, skill, seed, ticks) {
  const { input, hash, state } = await native(game, ["--player", `${root}experiments/take-over/hand.lua`, "--skill", skill, "--seed", seed, "--ticks", ticks]);
  return { tape: toTape(input), hash, seed, state };
}
