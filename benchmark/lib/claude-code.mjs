// Runs an attempt through Claude Code, signed in with a claude.ai plan.
//
// Claude Code carries the messages. The tools stay in this process: Claude Code
// starts `nc`, which passes its MCP messages on to a socket here. A tool runs
// only once the whole reply has arrived, as it does through the API.
import { execFile, execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir, userInfo } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { Attempt, SETTINGS } from "./agent.mjs";

const PLANS = ["pro", "max", "team"];
const QUIET_MINUTES = 15;
const PREFIX = "mcp__bench__"; // Claude Code puts this before the name of every tool

/** The plan's usage limit is near or reached. The attempt does not count. */
export class PlanLimit extends Error {}

/**
 * The whole environment of Claude Code. Nothing is passed on from this process,
 * so no API key and no other provider can slip in.
 */
export const environment = () => ({
  HOME: homedir(),
  USER: userInfo().username,
  PATH: "/usr/bin:/bin",
  TMPDIR: tmpdir(),
  CLAUDE_CODE_MAX_OUTPUT_TOKENS: String(SETTINGS.maxReply),
  MAX_MCP_OUTPUT_TOKENS: "1000000", // otherwise long documents are cut
  CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  CLAUDE_CODE_DISABLE_ATTACHMENTS: "1",
  CLAUDE_CODE_TOTAL_TOKENS_REMINDER: "off", // it would contradict our limit
  CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK: "1", // no other model may step in
  CLAUDE_CODE_DISABLE_NONSTREAMING_FALLBACK: "1",
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1",
  DISABLE_COMPACT: "1",
  DISABLE_AUTOUPDATER: "1",
  ENABLE_TOOL_SEARCH: "false",
});

/** Says why this login must not be used, or nothing if it is a claude.ai plan. */
export function loginProblem({ loggedIn, authMethod, apiProvider, subscriptionType }) {
  if (!loggedIn) return "Claude Code is not signed in. Run `claude auth login`.";
  if (authMethod !== "claude.ai" || apiProvider !== "firstParty" || !PLANS.includes(subscriptionType)) {
    return `Claude Code must be signed in with a claude.ai plan (${PLANS.join(", ")}), so that nothing is billed to the API. ` +
      `It reports ${authMethod}, ${apiProvider}, ${subscriptionType}.`;
  }
}

/** Finds Claude Code and checks its login. The path is fixed, so an update cannot change the version midway. */
export async function connect() {
  const command = realpathSync(process.env.BENCH_CLAUDE ?? execFileSync("/usr/bin/which", ["claude"], { encoding: "utf8" }).trim());
  const ask = async (...args) => (await promisify(execFile)(command, args, { env: environment() })
    .catch((e) => (e.stdout ? e : Promise.reject(e)))).stdout;
  const [version, status] = await Promise.all([ask("--version"), ask("auth", "status")]);
  const problem = loginProblem(JSON.parse(status));
  if (problem) throw new Error(problem);
  return { command, version: version.trim() };
}

/** Says why the run must pause, given what Claude Code last reported about the plan. */
export function planProblem(info) {
  if (!info?.rateLimitType && !info?.overageStatus) return "Claude Code did not report the plan's limits";
  if (info.isUsingOverage || info.overageInUse) return "the plan is using paid extra usage";
  if (info.status === "rejected") return "the plan's usage limit was reached";
  // If extra usage is not certainly off, stop before the limit instead of at it.
  const high = Object.values(info.unifiedWindows ?? {}).some((w) => w.utilization >= 0.8);
  if (info.overageStatus !== "rejected" && (info.status !== "allowed" || high)) {
    return "the plan's usage limit is near, and paid extra usage may be on";
  }
}

const resets = (info) => (info?.resetsAt ? `. It resets at ${new Date(info.resetsAt * 1000).toLocaleString("en-GB")}` : "");

/** Answers Claude Code's MCP messages. `call` gets every use of a tool. */
async function serveTools(path, tools, call) {
  const server = createServer((socket) => {
    socket.on("error", () => {});
    createInterface({ input: socket }).on("line", async (line) => {
      const { id, method, params } = JSON.parse(line);
      if (id === undefined) return; // a notification
      const answer = (body) => socket.write(JSON.stringify({ jsonrpc: "2.0", id, ...body }) + "\n");
      if (method === "initialize") {
        const { protocolVersion } = params;
        answer({ result: { protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "bench", version: "1" } } });
      } else if (method === "tools/list") {
        const _meta = { "anthropic/maxResultSizeChars": 500_000 };
        answer({ result: { tools: tools.map(({ input_schema, ...t }) => ({ ...t, inputSchema: input_schema, _meta })) } });
      } else if (method === "tools/call") {
        call(params._meta?.["claudecode/toolUseId"], params.name, params.arguments, ({ ok, output }) =>
          answer({ result: { content: [{ type: "text", text: output }], isError: !ok } }));
      } else if (method === "ping") answer({ result: {} });
      else answer({ error: { code: -32601, message: "Not supported" } });
    });
  });
  await new Promise((ready) => server.listen(path, ready));
  return server;
}

/**
 * Runs and scores one attempt. Errors of Claude Code, the plan or the rig are
 * thrown, so that the attempt is run again and never counts as a failed game.
 * `env` is only for the tests, which put a pretend model in place of the real one.
 */
export async function attempt({ client, env = {}, signal, onPlan = () => {}, ...options }) {
  const a = new Attempt(options);
  const socketFolder = mkdtempSync(join(tmpdir(), "bench-"));
  const socket = join(socketFolder, "s");
  // Claude Code tells the model its folder, so every attempt gets the same empty one.
  const cwd = join(tmpdir(), "smolcade-bench-empty");
  mkdirSync(cwd, { recursive: true });
  if (readdirSync(cwd).length) throw new Error(`${cwd} should be empty.`);

  let done, fail;
  const ended = new Promise((resolve, reject) => ((done = resolve), (fail = reject)));
  ended.catch(() => {}); // it is awaited below, after the process has started
  const guard = (work) => (...args) => Promise.resolve().then(() => work(...args)).catch(fail);

  let plan; // what Claude Code last said about the plan's limits
  let current; // the reply that is arriving
  let over = false;
  let ending;
  const waiting = [];
  const settle = (id) => {
    current.open.delete(id);
    if (current.stopped && !current.open.size) ending ??= a.limit();
    if (ending) stop(ending);
  };
  const stop = (why) => {
    over = true;
    done(why);
  };
  let busy = false;
  /** Runs the tools of a complete reply, one after another. */
  const runTools = guard(async () => {
    if (busy || !current?.stopped) return;
    busy = true;
    while (waiting.length && !over) {
      const { id, name, input, answer } = waiting.shift();
      const result = await a.tool(name, input);
      a.messages.push({ role: "user", content: [{ type: "tool_result", tool_use_id: id, content: result.output, is_error: !result.ok }] });
      settle(id);
      if (!over) answer(result); // at a limit there is no answer, so no further reply is asked for
    }
    busy = false;
  });
  const server = await serveTools(socket, a.tools, (id, name, input, answer) => {
    waiting.push({ id, name, input, answer });
    runTools();
  });

  const events = {
    system(event) {
      if (event.subtype !== "init") return;
      const { tools, mcp_servers, apiKeySource, model } = event;
      const wanted = a.tools.map((t) => PREFIX + t.name);
      if (String([...tools].sort()) !== String(wanted.sort())) throw new Error(`Claude Code offers other tools: ${tools}`);
      if (mcp_servers.length !== 1 || apiKeySource !== "none" || model !== SETTINGS.model) {
        throw new Error(`Claude Code started with other settings: ${JSON.stringify({ mcp_servers, apiKeySource, model })}`);
      }
    },
    stream_event({ event }) {
      if (event.type === "message_start") {
        if (ending) return stop(ending); // it goes on by itself after a finished reply
        if (a.used.turns && planProblem(plan)) throw new PlanLimit(planProblem(plan) + resets(plan));
        const { id, model, usage } = event.message;
        current = { id, model, usage, open: new Set() };
      } else if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
        current.open.add(event.content_block.id);
      } else if (event.type === "message_delta") {
        current.stop_reason = event.delta.stop_reason;
        for (const [key, value] of Object.entries(event.usage)) if (value != null) current.usage[key] = value;
      } else if (event.type === "message_stop") {
        current.stopped = true;
        ending = a.reply(current.model, current.stop_reason, current.usage);
        if (ending && ending !== "finished") stop(ending);
        else if (!ending) runTools();
      }
    },
    assistant({ message, error }) {
      if (error === "rate_limit") throw new PlanLimit("the plan's usage limit was reached" + resets(plan));
      // It takes a conversation of about 180,000 tokens. That is a limit like the others, so the attempt counts.
      if (error === "invalid_request" && a.used.turns && /^Prompt is too long/.test(message.content[0]?.text)) return stop("conversation too long");
      if (error) throw new Error(`Claude Code: ${error} ${JSON.stringify(message.content)}`);
      a.messages.push({ role: "assistant", content: message.content });
    },
    user({ message }) {
      // Claude Code itself answers a call it cannot pass on, such as an unknown tool.
      for (const block of Array.isArray(message.content) ? message.content : []) {
        if (block.type !== "tool_result" || !current?.open.has(block.tool_use_id)) continue;
        a.messages.push({ role: "user", content: [block] });
        settle(block.tool_use_id);
      }
    },
    rate_limit_event({ rate_limit_info }) {
      plan = rate_limit_info;
      onPlan(plan);
      const problem = planProblem(plan);
      if (problem) throw new PlanLimit(problem + resets(plan));
    },
    result(event) {
      if (event.api_error_status === 429) throw new PlanLimit("the plan's usage limit was reached" + resets(plan));
      if (event.is_error || !ending) throw new Error(`Claude Code stopped: ${event.subtype} ${event.result ?? ""}`);
      if (planProblem(plan)) throw new PlanLimit(planProblem(plan) + resets(plan));
      const u = event.usage;
      const theirs = u.input_tokens + u.cache_creation_input_tokens + u.cache_read_input_tokens + u.output_tokens;
      if (theirs !== a.used.tokens) throw new Error(`Claude Code counts ${theirs} tokens, the rig ${a.used.tokens}.`);
      stop(ending);
    },
  };

  const mcp = { mcpServers: { bench: { command: "/usr/bin/nc", args: ["-U", socket] } } };
  const child = spawn(client.command, [
    "-p", "--model", SETTINGS.model, "--effort", SETTINGS.effort, "--system-prompt", a.system,
    "--tools", "", "--allowedTools", "mcp__bench", "--strict-mcp-config", "--mcp-config", JSON.stringify(mcp),
    "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence",
    "--output-format", "stream-json", "--include-partial-messages", "--verbose",
  ], { cwd, env: { ...environment(), ...env }, stdio: ["pipe", "pipe", "pipe"], detached: true });
  child.stdin.on("error", () => {});
  child.stdin.end(a.user);
  let errors = "";
  child.stderr.on("data", (chunk) => (errors = (errors + chunk).slice(-2000)));
  child.on("error", fail);
  let quiet;
  const alive = () => {
    clearTimeout(quiet);
    quiet = setTimeout(() => fail(new Error(`Claude Code was silent for ${QUIET_MINUTES} minutes.`)), QUIET_MINUTES * 60_000);
  };
  alive();
  createInterface({ input: child.stdout }).on("line", (line) => {
    if (over) return;
    alive();
    if (!line.startsWith("{")) return;
    try {
      const event = JSON.parse(line);
      events[event.type]?.(event);
    } catch (error) {
      over = true;
      fail(error);
    }
  });
  const closed = new Promise((resolve) => child.on("close", resolve));
  closed.then((code) => fail(new Error(`Claude Code ended early with code ${code}: ${errors}`)));
  const abort = () => fail(new PlanLimit("the run was paused"));
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();

  try {
    ending = await ended;
  } finally {
    over = true;
    clearTimeout(quiet);
    signal?.removeEventListener("abort", abort);
    try {
      process.kill(-child.pid, "SIGKILL"); // its own process group, so `nc` ends too
    } catch {}
    await closed;
    server.close();
    rmSync(socketFolder, { recursive: true, force: true });
    a.save();
  }
  return a.finish(ending);
}
