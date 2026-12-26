// What an attempt is, whoever runs the model: the prompt, the tools, the limits
// and the counting. claude-code.mjs and api.mjs carry the messages.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { engines, score } from "./score.mjs";

const root = join(import.meta.dirname, "..");
const text = (path) => readFileSync(join(root, path), "utf8");

// Fixed before any run. Changing one of these makes a new benchmark.
export const SETTINGS = {
  model: "claude-haiku-5-5",
  effort: "medium",
  maxTurns: 40,
  maxTokens: 2_000_000,
  maxReply: 64_000,
};
// Dollars per million tokens, for prompts up to 100,000 tokens and beyond.
// https://platform.claude.com/docs/en/about-claude/pricing, 24 December 2026
export const PRICES = {
  "claude-haiku-5-5": [
    { input: 0.1, write: 0.125, read: 0.01, output: 0.5 },
    { input: 0.5, write: 0.625, read: 0.05, output: 2.5 },
  ],
};
const MAX_OUTPUT = 8000; // characters of a command's output that the model sees

export const FILES = {
  smolcade: ["game.json", "main.lua", "tests.lua"],
  phaser: ["main.js", "tests.js"],
};

const skills = join(root, "node_modules/phaser/skills");
const withoutHeader = (markdown) => markdown.replace(/^---\n[\s\S]*?\n---\n/, "").trim();
const docs = {
  phaser: {
    names: () => readdirSync(skills).filter((name) => existsSync(join(skills, name, "SKILL.md"))),
    read: (name) => withoutHeader(readFileSync(join(skills, name, "SKILL.md"), "utf8")),
  },
};

/** The user part is the same for both engines, letter for letter. */
export function prompt(game, engine) {
  const files = FILES[engine];
  const system = text("prompts/system.md")
    .replace("{files}", files.map((f) => `\`${f}\``).join(", "))
    .replace("{tests}", `\`${files.at(-1)}\``)
    .replace("{turns}", SETTINGS.maxTurns)
    .replace("{tokens}", SETTINGS.maxTokens.toLocaleString("en-US"));
  const guide = engine === "smolcade"
    ? text("prompts/smolcade.md") + text("../GAMES.md")
    : text("prompts/phaser.md").replace("{version}", JSON.parse(text("node_modules/phaser/package.json")).version) +
      docs.phaser.read("phaser4-core");
  return { system: system + guide, user: text("prompts/task.md") + "\n" + text(`games/${game}/spec.md`) };
}

const object = (properties, required = Object.keys(properties)) =>
  ({ type: "object", properties, required, additionalProperties: false });
const string = (description) => ({ type: "string", description });

export function toolList(engine) {
  const file = { type: "string", enum: FILES[engine] };
  const command = { type: "string", enum: ["check", "test", "sim"] };
  const tool = (name, description, input_schema) => ({ name, description, input_schema });
  return [
    tool("write_file", "Create or replace a file.", object({ file, content: string("The whole file") })),
    tool("edit_file", "Replace a piece of text that occurs exactly once in a file.",
      object({ file, old: string("The text to replace"), new: string("The new text") })),
    tool("read_file", "Read a file you have written.", object({ file })),
    tool("run", "Run the game without a screen: `check` finds crashes, `test` runs your tests, `sim` plays and shows what happened.",
      object({ command, args: string("Options for sim, separated by spaces") }, ["command"])),
    // Smolcade has no more documents: its whole manual is in the prompt.
    ...(engine === "phaser"
      ? [tool("read_docs", "Open one of the engine's documents.", object({ name: { type: "string", enum: docs.phaser.names() } })),
        tool("search_api", "Search Phaser's type definitions for a word or phrase.", object({ query: string("Such as setInteractive") }))]
      : []),
  ];
}

let definitions;
function searchApi(query) {
  definitions ??= readFileSync(join(root, "node_modules/phaser/types/phaser.d.ts"), "utf8").split("\n");
  const wanted = query.toLowerCase();
  const found = [];
  definitions.forEach((line, i) => line.toLowerCase().includes(wanted) && found.push(i));
  if (!found.length) return "Nothing found.";
  // With few matches there is room for the comment above each one.
  const context = found.length <= 5 ? 14 : 0;
  const parts = found.slice(0, 40).map((i) => definitions.slice(Math.max(0, i - context), i + 1).join("\n"));
  return `${found.length} lines match${found.length > 40 ? ", here are the first 40" : ""}:\n${parts.join("\n")}`;
}

async function useTool(engine, folder, name, input) {
  const bad = (output) => ({ ok: false, output });
  const tool = toolList(engine).find((t) => t.name === name);
  if (!tool) return bad(`There is no tool called ${name}.`);
  // Also what keeps the model inside its folder: only the listed names pass.
  for (const [key, rule] of Object.entries(tool.input_schema.properties)) {
    const value = input?.[key];
    if (value === undefined && !tool.input_schema.required.includes(key)) continue;
    if (typeof value !== "string") return bad(`${key} must be a text.`);
    if (rule.enum && !rule.enum.includes(value)) return bad(`${key} must be one of: ${rule.enum.join(", ")}`);
  }
  if (name === "read_docs") return { ok: true, output: docs[engine].read(input.name) };
  if (name === "search_api") return { ok: true, output: searchApi(input.query) };
  if (name === "run") {
    const args = input.command === "sim" ? (input.args ?? "").split(/\s+/).filter(Boolean) : [];
    const { ok, output, timedOut } = await engines[engine].command(folder, input.command, args);
    if (output.length <= MAX_OUTPUT) return { ok, output, timedOut };
    const half = MAX_OUTPUT / 2;
    const note = `\n[${output.length - MAX_OUTPUT} characters left out]\n`;
    return { ok, output: output.slice(0, half) + note + output.slice(-half), timedOut };
  }
  const path = join(folder, input.file);
  if (name === "write_file") {
    writeFileSync(path, input.content);
    return { ok: true, output: "Written." };
  }
  if (!existsSync(path)) return bad(`${input.file} does not exist yet.`);
  const content = readFileSync(path, "utf8");
  if (name === "read_file") return { ok: true, output: content || "(empty)" };
  const count = input.old ? content.split(input.old).length - 1 : 0;
  if (count !== 1) return bad(`The old text occurs ${count} times in ${input.file}. It must occur exactly once.`);
  writeFileSync(path, content.replace(input.old, () => input.new));
  return { ok: true, output: "Changed." };
}

/** Splits an API usage record into everything read, the cached part, and what was written. */
function count(usage) {
  const written = usage.cache_creation_input_tokens ?? 0;
  const cached = usage.cache_read_input_tokens ?? 0;
  return { written, cached, input: usage.input_tokens + written + cached, output: usage.output_tokens };
}

export function cost(model, usage) {
  const { written, cached, input, output } = count(usage);
  const price = PRICES[model][input > 100_000 ? 1 : 0];
  return (usage.input_tokens * price.input + written * price.write + cached * price.read + output * price.output) / 1e6;
}

/** A command was too slow because of the computer, not the game. The attempt does not count. */
export class BusyComputer extends Error {}

/** One attempt: counts every reply, runs the tools and says when a limit is reached. */
export class Attempt {
  constructor({ game, engine, folder, spend = () => {}, quiet = async () => {} }) {
    Object.assign(this, { game, engine, folder, spend, quiet, work: join(folder, "work"), tools: toolList(engine) });
    Object.assign(this, prompt(game, engine));
    this.messages = [{ role: "user", content: this.user }];
    this.replies = [];
    this.timeouts = []; // commands that hit a time limit, with the files of that moment
    this.used = { turns: 0, tokens: 0, input: 0, cached: 0, output: 0, dollars: 0, fixes: 0 };
    this.failing = false; // the last command failed and nothing has changed since
    this.started = Date.now();
    mkdirSync(this.work, { recursive: true });
  }

  /** Counts a complete reply. Returns why the attempt must end, if it must. */
  reply(model, stop_reason, usage) {
    if (model !== SETTINGS.model) throw new Error(`The reply came from ${model}, not from ${SETTINGS.model}.`);
    const { input, cached, output } = count(usage);
    const dollars = cost(model, usage);
    const { used } = this;
    used.turns++;
    used.input += input;
    used.cached += cached;
    used.output += output;
    used.tokens += input + output;
    used.dollars += dollars;
    this.replies.push({ model, stop_reason, usage });
    this.save();
    this.spend(dollars);
    // A cut-off reply may hold half a tool call, so none of it is run.
    if (stop_reason !== "tool_use") return { end_turn: "finished", max_tokens: "reply too long" }[stop_reason] ?? stop_reason;
  }

  async tool(name, input) {
    const { ok, output, timedOut } = await useTool(this.engine, this.work, name, input);
    if (timedOut) {
      const files = Object.fromEntries(readdirSync(this.work).map((file) => [file, readFileSync(join(this.work, file), "utf8")]));
      this.timeouts.push({ reply: this.used.turns, input, files });
    }
    if (name === "run") this.failing = !ok;
    else if (ok && this.failing && /^(write|edit)_file$/.test(name)) {
      this.used.fixes++;
      this.failing = false;
    }
    return { ok, output: output || "(no output)" };
  }

  /** The limit that was reached, looked at once a reply's tools have run. */
  limit() {
    if (this.used.turns >= SETTINGS.maxTurns) return "turn limit";
    if (this.used.tokens >= SETTINGS.maxTokens) return "token limit";
  }

  /**
   * Repeats each command that hit a time limit, with the same files on a quiet computer.
   * If it finishes now, the computer was at fault. If not, the game is, and the attempt counts.
   */
  async judgeTimeouts() {
    if (this.timeouts.length) await this.quiet();
    for (const { input, files } of this.timeouts) {
      const folder = mkdtempSync(join(tmpdir(), "bench-again-"));
      try {
        for (const [file, content] of Object.entries(files)) writeFileSync(join(folder, file), content);
        const { timedOut } = await useTool(this.engine, folder, "run", input);
        if (!timedOut) throw new BusyComputer(`\`${input.command}\` hit a time limit, but not when it was repeated`);
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    }
  }

  save() {
    const { system, tools, messages, replies } = this;
    writeFileSync(join(this.folder, "transcript.json"), JSON.stringify({ system, tools, messages, replies }, null, 1));
  }

  /** Scores whatever is in the folder, however the attempt ended. */
  async finish(ending) {
    this.save();
    const { game, engine } = this;
    await this.judgeTimeouts();
    let scored = await score(game, engine, this.work);
    const scoredAgain = Boolean(scored.timedOut);
    if (scoredAgain) {
      await this.quiet();
      scored = await score(game, engine, this.work); // this one counts
    }
    const { success, passed, checks } = scored;
    const timeouts = { commands: this.timeouts.map(({ reply, input }) => ({ reply, ...input })), scoredAgain };
    const seconds = Math.round((Date.now() - this.started) / 1000);
    const { model } = SETTINGS; // reply() refuses any other
    const result = { game, engine, model, success, passed, of: checks.length, ending, ...this.used, seconds, timeouts, checks };
    writeFileSync(join(this.folder, "result.json"), JSON.stringify(result, null, 1));
    return result;
  }
}
