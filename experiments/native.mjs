// Plays games with the native engine, for comparison with the browser build.
import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

export const root = fileURLToPath(new URL("..", import.meta.url));
const run = promisify(execFile);

export async function nativeHash({ folder, ticks, seed, steps }) {
  const input = steps.map((step) => step.join(":")).join(",");
  const args = ["sim", root + folder, "--ticks", ticks, "--seed", seed, "--json"];
  if (input) args.push("--input", input);
  const options = { maxBuffer: 64 * 1024 * 1024 };
  const { stdout } = await run(root + "target/release/smolcade", args.map(String), options);
  return JSON.parse(stdout).hash;
}

export async function nativeHashes(games) {
  const hashes = [];
  let next = 0;
  const worker = async () => {
    while (next < games.length) {
      const i = next++;
      hashes[i] = await nativeHash(games[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.ceil(availableParallelism() / 2) }, worker));
  return hashes;
}

// One line per kind of game. `ok` is false if anything differed or is missing.
export function compare(games, native, browser) {
  let ok = true;
  const lines = [...new Set(games.map((g) => g.kind))].map((kind) => {
    const own = games.map((g, i) => i).filter((i) => games[i].kind === kind);
    const different = own.filter((i) => browser[i] !== native[i]).length;
    if (different > 0) ok = false;
    const distinct = new Set(own.map((i) => native[i])).size;
    return `${kind}: ${different} of ${own.length} games differed (${distinct} distinct results)`;
  });
  return { ok, lines };
}
