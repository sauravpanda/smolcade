// Runs programs that execute agent-written code. macOS enforces the limits
// (see `sandbox-exec`), and child processes inherit them.
import { spawn } from "node:child_process";
import { realpathSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const quote = (path) => JSON.stringify(realpathSync(path));

function profile(readable, scratch) {
  return `(version 1)
(allow default)
(deny network*)
(deny file-write*)
(allow file-write* (subpath ${quote(scratch)}) (literal "/dev/null"))
(deny file-read-data (subpath "/Users") (subpath "/Volumes") (subpath "/private/tmp") (subpath "/private/var/folders"))
(allow file-read-data (subpath ${quote(scratch)}) ${readable.map((p) => `(subpath ${quote(p)})`).join(" ")})`;
}

/** Starts `command`, able to read `readable` and write only to a scratch folder. */
export function start(command, args, { readable, cwd, stdio = "pipe" }) {
  if (process.platform !== "darwin") {
    throw new Error("The rig isolates agent code with macOS sandbox-exec. Other systems are not supported yet.");
  }
  const scratch = mkdtempSync(join(tmpdir(), "smolcade-bench-"));
  const rules = profile([command, ...readable], scratch);
  const child = spawn("/usr/bin/sandbox-exec", ["-p", rules, command, ...args(scratch)], {
    cwd: cwd ?? scratch,
    stdio,
    detached: true, // its own process group, so stop() reaches its children
    env: { PATH: "/usr/bin:/bin", HOME: scratch, TMPDIR: scratch }, // no API keys
  });
  child.on("error", () => {});
  const ended = new Promise((resolve) => child.on("close", (code) => resolve(code)));
  const stop = async () => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {}
    await ended;
    rmSync(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  };
  return { child, ended, stop };
}

/** Runs to the end and returns everything printed. */
export async function run(command, args, options, seconds = 60) {
  const { child, ended, stop } = start(command, () => args, options);
  let output = "";
  let timedOut = false;
  const add = (chunk) => {
    if (output.length < 1_000_000) output += chunk;
  };
  child.stdout.on("data", add);
  child.stderr.on("data", add);
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL");
  }, seconds * 1000);
  const code = await ended;
  clearTimeout(timer);
  await stop();
  if (timedOut) output += `\nerror: stopped after ${seconds} seconds`;
  return { ok: code === 0 && !timedOut, output, timedOut };
}
