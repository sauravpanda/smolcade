// One attempt: a model writes one game with one engine, within fixed limits.
import Anthropic from "@anthropic-ai/sdk";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { engines, score } from "./score.mjs";

const root = join(import.meta.dirname, "..");
const text = (path) => readFileSync(join(root, path), "utf8");

// Fixed before any run. Changing one of these makes a new benchmark.
export const SETTINGS = {
  model: "claude-haiku-5-5",
  effort: "medium",
  maxTurns: 40,
  maxTokens: 600_000,
  maxReply: 16_000,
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
  smolcade: {
    names: () => ["pong"],
    read: () => FILES.smolcade.map((f) => `### ${f}\n\n${text(`../games/pong/${f}`)}`).join("\n"),
  },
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
    tool("read_docs", "Open one of the engine's documents.", object({ name: { type: "string", enum: docs[engine].names() } })),
    ...(engine === "phaser"
      ? [tool("search_api", "Search Phaser's type definitions for a word or phrase.", object({ query: string("Such as setInteractive") }))]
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
    const { ok, output } = await engines[engine].command(folder, input.command, args);
    if (output.length <= MAX_OUTPUT) return { ok, output };
    const half = MAX_OUTPUT / 2;
    const note = `\n[${output.length - MAX_OUTPUT} characters left out]\n`;
    return { ok, output: output.slice(0, half) + note + output.slice(-half) };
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

/**
 * Runs and scores one attempt. Errors of the API or the rig are thrown, so
 * that the attempt is run again and never counts as a failed game.
 */
export async function attempt({ client, game, engine, folder, spend = () => {} }) {
  const work = join(folder, "work");
  mkdirSync(work, { recursive: true });
  const { system, user } = prompt(game, engine);
  const tools = toolList(engine);
  const messages = [{ role: "user", content: user }];
  const used = { turns: 0, tokens: 0, input: 0, cached: 0, output: 0, dollars: 0, fixes: 0 };
  const replies = [];
  let failing = false; // the last command failed and nothing has changed since
  let ending;
  const started = Date.now();

  while (!ending) {
    const reply = await client.messages.create({
      model: SETTINGS.model,
      max_tokens: SETTINGS.maxReply,
      output_config: { effort: SETTINGS.effort },
      cache_control: { type: "ephemeral" },
      system,
      tools,
      messages,
    });
    const { input, cached, output } = count(reply.usage);
    const dollars = cost(SETTINGS.model, reply.usage);
    used.turns++;
    used.input += input;
    used.cached += cached;
    used.output += output;
    used.tokens += input + output;
    used.dollars += dollars;
    replies.push({ stop_reason: reply.stop_reason, usage: reply.usage });
    messages.push({ role: "assistant", content: reply.content });

    if (reply.stop_reason === "tool_use") {
      const results = [];
      for (const block of reply.content.filter((b) => b.type === "tool_use")) {
        const { ok, output } = await useTool(engine, work, block.name, block.input);
        if (block.name === "run") failing = !ok;
        else if (ok && failing && /^(write|edit)_file$/.test(block.name)) {
          used.fixes++;
          failing = false;
        }
        results.push({ type: "tool_result", tool_use_id: block.id, content: output || "(no output)", is_error: !ok });
      }
      messages.push({ role: "user", content: results });
      if (used.turns >= SETTINGS.maxTurns) ending = "turn limit";
      else if (used.tokens >= SETTINGS.maxTokens) ending = "token limit";
    } else {
      // A cut-off reply may hold half a tool call, so none of it is run.
      ending = { end_turn: "finished", max_tokens: "reply too long" }[reply.stop_reason] ?? reply.stop_reason;
    }
    writeFileSync(join(folder, "transcript.json"), JSON.stringify({ system, tools, messages, replies }, null, 1));
    spend(dollars);
  }

  // Whatever is in the folder at the end is scored, however the attempt ended.
  const { success, passed, checks } = await score(game, engine, work);
  const seconds = Math.round((Date.now() - started) / 1000);
  const result = { game, engine, success, passed, of: checks.length, ending, ...used, seconds, checks };
  writeFileSync(join(folder, "result.json"), JSON.stringify(result, null, 1));
  return result;
}

export const connect = (options) => new Anthropic({ maxRetries: 6, ...options });
