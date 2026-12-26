// Says what every reply of an attempt did, what it cost, and why it was needed.
//
//   node replies.mjs            the tables for the README, and every reply in replies.md
//   node replies.mjs --replay   runs every command of Smolcade's agents again with
//                               the engine that is built now, and shows what differs
//
// An attempt's tokens are the sum over its replies of what each one read and wrote.
// So the difference between the engines splits up exactly, without any model.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resampledRange } from "./lib/stats.mjs";

const RUNS = ["v2-pilot", "v2-runner-again"];
const root = import.meta.dirname;
const read = JSON.parse(readFileSync(join(root, "replies-read.json"), "utf8"));

export const CAUSES = {
  write: "Writing the game",
  look: "A second look, though all had passed",
  test: "A wrong test by the agent",
  apart: "Tests run apart from the first check",
  again: "One more test, or all run again, though all had passed",
  engine: "An error from the engine",
  picture: "The text picture was hard to read",
  call: "A wrong call of a tool",
  end: "The closing message",
};

/** Puts the messages of a transcript together again, one group for each reply. */
function group({ messages, replies }) {
  const groups = [];
  const open = new Set();
  let answered = true;
  for (const { role, content } of messages.slice(1)) {
    for (const block of content) {
      if (role === "assistant") {
        if (answered && !open.size) groups.push({ uses: [], text: "" });
        answered = false;
        const reply = groups.at(-1);
        if (block.type === "text") reply.text += block.text;
        if (block.type !== "tool_use") continue;
        open.add(block.id);
        const name = block.name.replace("mcp__bench__", "");
        reply.uses.push({ id: block.id, name, input: block.input });
      } else {
        const use = groups.at(-1).uses.find((u) => u.id === block.tool_use_id);
        const { content: c } = block;
        Object.assign(use, { failed: Boolean(block.is_error), output: typeof c === "string" ? c : c.map((b) => b.text).join("") });
        open.delete(block.tool_use_id);
        answered = true;
      }
    }
  }
  if (groups.length !== replies.length) throw new Error(`${groups.length} groups for ${replies.length} replies`);
  return groups.map((g, i) => {
    const u = replies[i].usage;
    const input = u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    return { ...g, input, output: u.output_tokens, thinking: u.output_tokens_details?.thinking_tokens ?? 0, stop: replies[i].stop_reason };
  });
}

const did = ({ name, input, failed }) => {
  if (name !== "run") return `${name.replace("_file", "")} ${input.file ?? input.name ?? input.query}`;
  return `${input.command.split(" ")[0]}${failed ? " (failed)" : ""}`;
};

/** The cause, from what happened before. Only replies-read.json knows better, after reading. */
function cause(replies, i, key) {
  if (i === 0) return "write";
  const { uses } = replies[i];
  if (!uses.length) return "end";
  if (read.causes[key]) return read.causes[key];
  const before = replies[i - 1].uses.filter((u) => u.failed);
  if (before.some((u) => /must be (one of|a text)/.test(u.output))) return "call";
  if (before.some((u) => u.input.command === "check")) return "engine";
  if (before.some((u) => u.input.command === "test")) return "test";
  const tested = replies.slice(0, i).some((r) => r.uses.some((u) => u.input.command === "test"));
  if (!tested) return "apart";
  return uses.every((u) => u.input.command === "sim" || u.input.command?.startsWith("sim ")) ? "look" : "again";
}

function load() {
  const attempts = [];
  for (const run of RUNS) {
    for (const name of readdirSync(join(root, "runs", run)).sort()) {
      const folder = join(root, "runs", run, name);
      if (!existsSync(join(folder, "result.json"))) continue;
      const { game, engine, success, tokens, turns } = JSON.parse(readFileSync(join(folder, "result.json"), "utf8"));
      const replies = group(JSON.parse(readFileSync(join(folder, "transcript.json"), "utf8")));
      replies.forEach((r, i) => {
        r.key = `${run}/${name}:${i + 1}`;
        r.cause = cause(replies, i, r.key);
        r.tokens = r.input + r.output;
      });
      const sum = replies.reduce((n, r) => n + r.tokens, 0);
      if (sum !== tokens || replies.length !== turns) throw new Error(`${name}: ${sum} tokens counted, ${tokens} in the result`);
      attempts.push({ run, name, game, engine, success, tokens, replies });
    }
  }
  return attempts;
}

const k = (n) => `${n < 0 ? "−" : ""}${(Math.abs(n) / 1000).toFixed(1)}k`;
const signed = (n) => (n > 0 ? "+" : "") + k(n);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2;
};
const table = (head, rows) => [head, head.map(() => "---"), ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n");

function report(attempts) {
  const of = (engine, list = attempts) => list.filter((a) => a.engine === engine);
  const both = (value, list = attempts) => ["smolcade", "phaser"].map((e) => mean(of(e, list).map(value)));
  const spent = (a, c) => a.replies.filter((r) => r.cause === c).reduce((n, r) => n + r.tokens, 0);
  const [s, p] = both((a) => a.tokens);
  console.log(`${attempts.length} attempts. Smolcade ${k(s)}, Phaser ${k(p)}, difference ${signed(s - p)}\n`);

  const longest = of("smolcade").sort((a, b) => b.tokens - a.tokens).slice(0, 2);
  const others = attempts.filter((a) => !longest.includes(a));
  console.log(table(["Cause", "Replies S", "Replies P", "Attempts S", "Attempts P", "Tokens S", "Tokens P", "Difference", "95% range", "Without the 2 longest of S"],
    Object.keys(CAUSES).map((c) => {
      const replies = (e) => of(e).flatMap((a) => a.replies).filter((r) => r.cause === c).length;
      const having = (e) => of(e).filter((a) => a.replies.some((r) => r.cause === c)).length;
      const [x, y] = both((a) => spent(a, c));
      const measure = (list) => {
        const [m, n] = both((a) => spent(a, c), list);
        return m - n;
      };
      const [low, high] = resampledRange(attempts, measure);
      return [CAUSES[c], replies("smolcade"), replies("phaser"), having("smolcade"), having("phaser"), k(x), k(y), signed(x - y), `${signed(low)} to ${signed(high)}`, signed(measure(others))];
    })));

  const parts = Object.keys(CAUSES).filter((c) => !["write", "end"].includes(c));
  const games = [...new Set(attempts.map((a) => a.game))];
  console.log("\n" + table(["Game", "Replies S", "Replies P", "Difference in tokens", "Writing", "Closing", ...parts], games.map((g) => {
    const list = attempts.filter((a) => a.game === g);
    const gap = (value) => {
      const [m, n] = both(value, list);
      return m - n;
    };
    const [m, n] = both((a) => a.replies.length, list);
    return [g, m.toFixed(1), n.toFixed(1), signed(gap((a) => a.tokens)), ...["write", "end", ...parts].map((c) => signed(gap((a) => spent(a, c))))];
  })));

  const first = both((a) => a.replies[0].input);
  const wrote = both((a) => a.replies[0].output);
  console.log(`\nFirst reply reads ${first.map(k)}, writes ${wrote.map(k)}`);
  const closing = both((a) => a.replies.find((r) => r.cause === "end")?.input ?? 0);
  console.log(`Closing message reads ${closing.map(k)}`);
  console.log(`Median tokens ${["smolcade", "phaser"].map((e) => k(median(of(e).map((a) => a.tokens))))}`);
  const largest = [...attempts].sort((a, b) => b.tokens - a.tokens);
  console.log(`Largest: ${largest.slice(0, 5).map((a) => `${a.name} ${k(a.tokens)} ${a.replies.length} replies`).join(", ")}`);
  // What the output of a sim adds to every reply after it.
  const carried = both((a) => a.replies.reduce((n, r, i) => {
    const { uses, input, output } = r;
    const next = a.replies[i + 1];
    return uses.length && next && uses.every((u) => u.input.command === "sim") ? n + (next.input - input - output) * (a.replies.length - i - 1) : n;
  }, 0));
  console.log(`Output of sim, read again in later replies: ${carried.map(k)}`);
  if (attempts.length > 6) for (const n of [1, 2, 3]) {
    const out = (e) => [...of(e)].sort((a, b) => b.tokens - a.tokens).slice(n);
    const [m, q] = both((a) => a.tokens, [...out("smolcade"), ...out("phaser")]);
    const only = mean(largest.filter((a) => a.engine === "smolcade").slice(n).map((a) => a.tokens));
    console.log(`Without the ${n} largest of each engine: ${k(m)} and ${k(q)}, ${signed(m - q)}; only of Smolcade: ${signed(only - p)}`);
  }
  const looked = attempts.filter((a) => a.replies.at(-1).cause === "end");
  for (const e of ["smolcade", "phaser"]) {
    const [yes, no] = [true, false].map((want) => of(e, looked).filter((a) => a.replies.some((r) => r.cause === "look") === want));
    console.log(`${e}: with a second look ${yes.filter((a) => a.success).length} of ${yes.length} correct, without ${no.filter((a) => a.success).length} of ${no.length}`);
  }
  const why = {};
  for (const a of attempts) {
    for (const r of a.replies.filter((r) => r.cause === "test")) {
      if (!read.tests[r.key]) throw new Error(`${r.key} has no reason in replies-read.json`);
      const row = (why[read.tests[r.key]] ??= { smolcade: [0, 0], phaser: [0, 0] });
      row[a.engine][0]++;
      row[a.engine][1] += r.tokens;
    }
  }
  console.log("\n" + table(["Wrong tests", "Replies S", "Replies P", "Tokens per attempt S", "P"],
    Object.entries(why).map(([w, r]) => [w, r.smolcade[0], r.phaser[0], k(r.smolcade[1] / of("smolcade").length), k(r.phaser[1] / of("phaser").length)])));
}

function list(attempts) {
  const lines = ["# Every reply of the version 2 pilot and of runner again", "",
    "Written by `node replies.mjs`. What the causes mean, and what follows from them, is in the [README](README.md#why-smolcade-needs-more-replies).", ""];
  for (const run of RUNS) {
    lines.push(`## ${run}`, "");
    const rows = attempts.filter((a) => a.run === run).flatMap((a) => a.replies.map((r, i) => [
      i ? "" : `${a.name}${a.success ? "" : " (not correct)"}`, i + 1, r.uses.map(did).join(", ") || (r.stop === "end_turn" ? "says it is done" : "cut off"),
      r.input.toLocaleString("en-US"), r.output.toLocaleString("en-US"),
      CAUSES[r.cause] + (read.tests[r.key] ? `: ${read.tests[r.key]}` : ""),
    ]));
    lines.push(table(["Attempt", "Reply", "What it did", "Read", "Wrote", "Cause"], rows), "");
  }
  writeFileSync(join(root, "replies.md"), lines.join("\n"));
}

/** Runs what Smolcade's agents ran, with the same files at that moment, on the engine built now. */
async function replay(attempts) {
  const { command } = await import("./lib/smolcade.mjs");
  let same = 0, sizes = [0, 0];
  for (const a of attempts.filter((a) => a.engine === "smolcade")) {
    const folder = mkdtempSync(join(tmpdir(), "bench-replay-"));
    for (const r of a.replies) {
      for (const { name, input, output, failed } of r.uses) {
        const path = join(folder, input.file ?? "");
        if (name === "write_file") writeFileSync(path, input.content);
        if (name === "edit_file" && !failed) writeFileSync(path, readFileSync(path, "utf8").replace(input.old, () => input.new));
        if (name !== "run" || !["check", "test", "sim"].includes(input.command)) continue;
        const now = await command(folder, input.command, input.command === "sim" ? (input.args ?? "").split(/\s+/).filter(Boolean) : []);
        const error = (text) => text.split("\n").filter((l) => /^(error|FAIL)/.test(l)).join(" / ");
        if (now.ok === !failed && error(now.output) === error(output)) same++;
        else console.log(`${r.key} ${input.command}\n  then: ${error(output) || "ok"}\n  now:  ${error(now.output) || "ok"}`);
        if (input.command === "sim") sizes = [sizes[0] + output.length, sizes[1] + Math.min(now.output.length, 8000)];
      }
    }
    rmSync(folder, { recursive: true, force: true });
  }
  console.log(`${same} commands end the same way. Characters shown by sim: ${sizes[0]} then, ${sizes[1]} now.`);
}

const attempts = load();
if (process.argv.includes("--replay")) await replay(attempts);
else {
  for (const run of RUNS) report(attempts.filter((a) => a.run === run));
  list(attempts);
}
