// Pins the engines, so that all attempts of a run use the same ones.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "../..");
/** The Smolcade commit that is measured. Changing it makes a new benchmark. */
export const SMOLCADE = "1c80bde6e3ce89b1a494ec588de4525802bcaf1d";
const PARTS = ["crates/core", "crates/cli", "Cargo.toml", "Cargo.lock", "GAMES.md"];
const PROGRAMS = { cli: "target/release/smolcade", driver: "benchmark/driver/target/release/smolcade-bench-driver" };

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();

/** Files of the engine or its guide that are not as they were in the pinned commit. */
export const changed = () => [
  ...git("diff", "--name-only", SMOLCADE, "--", ...PARTS).split("\n"),
  ...git("ls-files", "--others", "--exclude-standard", "--", ...PARTS).split("\n"),
].filter(Boolean);

/** Builds the pinned engine and says exactly what will be used. */
export function pinned() {
  const files = changed();
  if (files.length) throw new Error(`The engine is not the pinned one (${SMOLCADE.slice(0, 7)}). Changed: ${files.join(", ")}`);
  const build = (...args) => execFileSync("cargo", ["build", "--release", "--locked", "--offline", ...args], { cwd: root, stdio: ["ignore", "ignore", "pipe"] });
  build("-p", "smolcade");
  build("--manifest-path", "benchmark/driver/Cargo.toml");
  const programs = Object.entries(PROGRAMS).map(([name, path]) => [name, createHash("sha256").update(readFileSync(join(root, path))).digest("hex")]);
  return {
    smolcade: SMOLCADE,
    programs: Object.fromEntries(programs),
    phaser: JSON.parse(readFileSync(join(root, "benchmark/node_modules/phaser/package.json"), "utf8")).version,
  };
}
