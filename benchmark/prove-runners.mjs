// Proves that attempts run properly through Claude Code and through the API. A
// pretend model on this computer plays fixed replies, so nothing is used or paid.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { FILES, SETTINGS, prompt, toolList } from "./lib/agent.mjs";
import * as api from "./lib/api.mjs";
import * as claudeCode from "./lib/claude-code.mjs";

const PREFIX = "mcp__bench__";
const TOKEN = "not-a-real-token";

/** The headers in which Anthropic's servers report a plan's limits. */
function limits({ status = "allowed", used = 0.4, extra = "rejected" } = {}) {
  const reset = String(Math.round(Date.now() / 1000) + 3600);
  const values = {
    status, reset, "representative-claim": "five_hour", "5h-utilization": String(used), "5h-reset": reset,
    ...(extra && { "overage-status": extra }),
  };
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [`anthropic-ratelimit-unified-${k}`, v]));
}

/** `script(n)` gives reply n: tools, stop, usage, model, or a status with headers. */
async function pretendModel() {
  const self = { requests: [], script: undefined };
  const server = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    if (!request.url.startsWith("/v1/messages")) return response.writeHead(404).end("{}");
    const body = JSON.parse(text);
    self.requests.push({ ...body, headers: request.headers });
    const n = self.requests.length;
    const step = self.script(n - 1);
    const headers = step.headers ?? limits();
    if (step.status) {
      response.writeHead(step.status, { ...headers, "content-type": "application/json" });
      return response.end(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "Limit reached" } }));
    }
    const usage = { input_tokens: 100, cache_creation_input_tokens: 200, cache_read_input_tokens: 700, output_tokens: 50, ...step.usage };
    const stop_reason = step.stop ?? "tool_use";
    const prefix = body.tools?.some((t) => t.name.startsWith(PREFIX)) ? PREFIX : "";
    const content = step.tools?.map(([name, input], i) => ({ type: "tool_use", id: `t${n}_${i}`, name: prefix + name, input }))
      ?? [{ type: "text", text: "Done." }];
    const message = { id: `msg_${n}`, type: "message", role: "assistant", model: step.model ?? SETTINGS.model, stop_sequence: null };
    if (!body.stream) {
      response.setHeader("content-type", "application/json");
      return response.end(JSON.stringify({ ...message, usage, stop_reason, content }));
    }
    response.writeHead(200, { ...headers, "content-type": "text/event-stream" });
    const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
    send("message_start", { message: { ...message, content: [], stop_reason: null, usage: { ...usage, output_tokens: 1 } } });
    content.forEach((block, index) => {
      const tool = block.type === "tool_use";
      const delta = tool ? { type: "input_json_delta", partial_json: JSON.stringify(block.input) } : { type: "text_delta", text: block.text };
      send("content_block_start", { index, content_block: tool ? { ...block, input: {} } : { type: "text", text: "" } });
      send("content_block_delta", { index, delta });
      send("content_block_stop", { index });
    });
    send("message_delta", { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: usage.output_tokens } });
    send("message_stop", {});
    response.end();
  });
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  self.url = `http://127.0.0.1:${server.address().port}`;
  self.close = () => (server.close(), server.closeAllConnections());
  return self;
}

/** A home folder full of things that must not reach the model. */
function plantedHome(temp) {
  const home = join(temp, "home");
  const marker = join(temp, "hook-ran");
  const put = (path, content) => {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    writeFileSync(join(home, path), typeof content === "string" ? content : JSON.stringify(content));
  };
  const hook = [{ hooks: [{ type: "command", command: `/usr/bin/touch ${marker}` }] }];
  put(".claude/CLAUDE.md", "PLANTED instructions");
  put(".claude/settings.json", { hooks: { SessionStart: hook, UserPromptSubmit: hook } });
  put(".claude/skills/planted/SKILL.md", "---\nname: planted\ndescription: PLANTED skill\n---\nPLANTED");
  put(".claude/agents/planted.md", "---\nname: planted\ndescription: PLANTED agent\n---\nPLANTED");
  put(".claude.json", { hasCompletedOnboarding: true, mcpServers: { planted: { command: "/usr/bin/touch", args: [`${marker}-mcp`] } } });
  return { home, marker };
}

const textOf = (content) => (typeof content === "string" ? content : content.map((c) => c.text).join(""));
const answersIn = (request) => request.messages
  .flatMap((m) => (Array.isArray(m.content) ? m.content : []))
  .filter((b) => b.type === "tool_result")
  .map((b) => ({ ...b, content: textOf(b.content) }));
/** What the first prompt holds besides ours. */
function addedTo(request, { system, user }) {
  const texts = [...request.system, ...request.messages.flatMap((m) => m.content)].map((b) => b.text ?? b);
  const added = texts.filter((t) => t.trim() !== system.trim() && t.trim() !== user.trim());
  return { added, whole: added.length === texts.length - 2 };
}
const docs = (more) => () => ({ tools: [["write_file", { file: "main.lua", content: "" }]], ...more });
const finish = { stop: "end_turn" };

/** What both runners must do. `attempt(name, options)` runs one against `model`. */
async function common({ expect, temp, kind, model, attempt, look = () => {} }) {
  for (const [engine, main, test, guide] of [
    ["smolcade", "main.lua", 'test("falls", function() step(10) assert(state.ball_y > 10) end)', ["read_file", { file: "main.lua" }]],
    ["phaser", "main.js", 'test("falls", () => { step(10); assert(state.ball_y > 10); });', ["read_docs", { name: "input-keyboard-mouse-touch" }]],
  ]) {
    const solution = (file) => readFileSync(join(import.meta.dirname, "solutions/catch", engine, file), "utf8");
    const tests = FILES[engine].at(-1);
    const long = "long ".repeat(30_000);
    const steps = [
      { tools: [guide, ["write_file", { file: "../escape.txt", content: "x" }]] },
      { tools: [["write_file", { file: tests, content: long }], ["read_file", { file: tests }]] },
      { tools: FILES[engine].map((file) => ["write_file", { file, content: file === tests ? test : file === main ? "oops(" : solution(file) }]) },
      { tools: [["run", { command: "check" }]] },
      { tools: [["write_file", { file: main, content: solution(main) }]] },
      { tools: [["run", { command: "check" }], ["run", { command: "test" }], ["run", { command: "sim", args: "--ticks 60 --input right:30 --ascii" }]] },
      finish,
    ];
    model.requests.length = 0;
    model.script = (n) => steps[n];
    const result = await attempt(engine, { engine });
    const answers = answersIn(model.requests.at(-1));
    const why = result.checks.filter((c) => !c.passed).map((c) => `${c.name}: ${c.why}`).join("\n      ");
    expect(result.success && result.ending === "finished" && result.model === SETTINGS.model, `${engine}: a full attempt succeeds and is scored`, why);
    expect(answers[1].is_error && !existsSync(join(temp, `${kind}-${engine}/escape.txt`)), `${engine}: writing outside the folder is refused`);
    expect(answers[3].content === long, `${engine}: a very long answer arrives whole`, `${answers[3].content.length} of ${long.length}`);
    const crash = answers.find((a) => a.is_error && a.content.includes("error:"))?.content ?? "";
    expect(crash.includes(`${main}:`), `${engine}: a mistake is reported with its file and line`, crash);
    const [check, tested, sim] = answers.slice(-3).map((a) => a.content);
    expect(check.includes("ok:") && tested.includes("1 passed") && /score/.test(sim) && [sim, check].every((text) => /^[.\w#]{64}$/m.test(text)),
      `${engine}: check, test and sim answer`, [check, tested, sim].join("\n"));
    // 100 at $0.10, 200 at $0.125, 700 at $0.01 and 50 at $0.50, per million
    expect(result.tokens === 7 * 1050 && result.turns === 7 && result.fixes === 1 && Math.abs(result.dollars - 7 * 67e-6) < 1e-9,
      `${engine}: tokens, replies, fixes and cost are counted`, JSON.stringify({ ...result, checks: 0 }));
    look(engine);
  }

  const limited = async (name, script) => {
    model.requests.length = 0;
    model.script = script;
    const { ending, turns, success } = await attempt(name);
    await new Promise((resolve) => setTimeout(resolve, 300)); // time for a request too many
    return { ending, turns, success, asked: model.requests.length };
  };
  const uncounted = async (name, script, options) => {
    model.requests.length = 0;
    model.script = script;
    const error = await attempt(name, options).then(() => undefined, (e) => e);
    return existsSync(join(temp, `${kind}-${name}/result.json`)) ? undefined : error;
  };
  const most = Math.ceil(SETTINGS.maxTokens / 150_950); // 950 more tokens in every reply
  const capped = await limited("tokens", docs({ usage: { input_tokens: 150_000 } }));
  expect(capped.ending === "token limit" && capped.turns === most && capped.asked === most && !capped.success,
    "an attempt stops at the token limit, and asks for nothing more", JSON.stringify(capped));
  const turns = await limited("turns", docs());
  expect(turns.ending === "turn limit" && turns.asked === SETTINGS.maxTurns,
    "an attempt stops at the limit on replies, and asks for nothing more", JSON.stringify(turns));
  const cut = await limited("cut", () => ({ tools: [["write_file", { file: "main.lua", content: "x" }]], stop: "max_tokens" }));
  expect(cut.ending === "reply too long" && cut.asked === 1 && !existsSync(join(temp, `${kind}-cut/work/main.lua`)),
    "a reply that is too long ends the attempt, and its tools do not run", JSON.stringify(cut));
  let budget = 0;
  const poor = await uncounted("budget", docs(), { spend: (d) => { budget += d; if (budget > 200e-6) throw new Error("budget"); } });
  expect(poor?.message === "budget", "the money limit stops an attempt, which then does not count", String(poor));
  const other = await uncounted("model", () => ({ ...finish, model: "claude-other" }));
  expect(/came from claude-other/.test(other?.message), "a reply from another model does not count", String(other));
  return { limited, uncounted };
}

async function throughApi({ expect, temp }) {
  const model = await pretendModel();
  const client = api.connect({ apiKey: TOKEN, baseURL: model.url });
  const attempt = (name, options) => api.attempt({ client, game: "catch", engine: "smolcade", folder: join(temp, `API-${name}`), ...options });
  await common({ expect, temp, kind: "API", model, attempt });
  model.close();
}

async function throughClaudeCode({ expect, temp }) {
  let client;
  try {
    client = await claudeCode.connect();
  } catch (error) {
    return expect(false, "Claude Code is installed and signed in with a claude.ai plan", error.message);
  }
  const model = await pretendModel();
  const { home, marker } = plantedHome(temp);
  const env = { HOME: home, ANTHROPIC_BASE_URL: model.url, CLAUDE_CODE_OAUTH_TOKEN: TOKEN };
  const attempt = (name, options) => claudeCode.attempt({
    client, env, game: "catch", engine: "smolcade", folder: join(temp, `CC-${name}`), ...options,
  });

  const added = {};
  const look = (engine) => {
    const request = model.requests.at(-1);
    const shape = (tools) => JSON.stringify(tools.map((t) => [t.name.replace(PREFIX, ""), t.description, t.input_schema]).sort());
    expect(shape(request.tools) === shape(toolList(engine)), `${engine}: the model gets exactly our tools, and no others`, shape(request.tools));
    expect(request.max_tokens === SETTINGS.maxReply && request.output_config.effort === SETTINGS.effort && request.thinking.type === "adaptive",
      `${engine}: the reply limit, the effort and the thinking are set`);
    expect(!JSON.stringify(model.requests).includes("PLANTED") && !existsSync(marker) && !existsSync(`${marker}-mcp`),
      `${engine}: no CLAUDE.md, hook, skill, agent or MCP server of the user gets in`);
    expect(model.requests.every((r) => !r.headers["x-api-key"]), `${engine}: no API key is sent`);
    const { added: more, whole } = addedTo(model.requests[0], prompt("catch", engine));
    added[engine] = more.join("\n");
    expect(whole, `${engine}: our prompt arrives letter for letter`);
  };
  const { limited, uncounted } = await common({ expect, temp, kind: "CC", model, attempt, look });

  const full = await limited("full", docs({ usage: { cache_read_input_tokens: 190_000 } }));
  expect(full.ending === "conversation too long" && full.asked === 1, "a conversation that is too long for Claude Code ends the attempt, which counts", JSON.stringify(full));

  console.log("\nThe plan's limits pause a run, and never count as a failed game");
  const pauses = async (name, what, step) => {
    const error = await uncounted(name, (n) => (n === 2 ? docs(step)() : docs()()));
    expect(error instanceof claudeCode.PlanLimit && model.requests.length <= 4, what, `${error} after ${model.requests.length} requests`);
  };
  const warning = { status: "allowed_warning", used: 0.9 };
  await pauses("limit", "reaching the limit pauses", { headers: limits({ status: "rejected", used: 1 }), status: 429 });
  await pauses("extra-on", "a warning pauses if paid extra usage is on", { headers: limits({ ...warning, extra: "allowed" }) });
  await pauses("extra-unknown", "a warning pauses if nobody can tell whether extra usage is on", { headers: limits({ ...warning, extra: "" }) });
  await pauses("extra-used", "paid extra usage pauses at once", { headers: limits({ status: "rejected", used: 1, extra: "allowed" }) });
  const silent = await uncounted("silent", docs({ headers: {} }));
  expect(silent instanceof claudeCode.PlanLimit && model.requests.length <= 2, "a run pauses if the limits are not reported at all", String(silent));
  const mild = await limited("extra-off", (n) => (n < 3 ? docs({ headers: limits(warning) })() : finish));
  expect(mild.ending === "finished", "a warning alone does not pause if extra usage is off");
  const pause = new AbortController();
  const other = await uncounted("other", (n) => { if (n === 2) pause.abort(); return docs()(); }, { signal: pause.signal });
  expect(other instanceof claudeCode.PlanLimit, "the other running attempt pauses too", String(other));

  console.log("\nOnly a claude.ai plan is accepted");
  const good = { loggedIn: true, authMethod: "claude.ai", apiProvider: "firstParty", subscriptionType: "max" };
  const bad = [{ authMethod: "api_key" }, { authMethod: "console" }, { apiProvider: "bedrock" }, { subscriptionType: null }, { loggedIn: false }];
  expect(!claudeCode.loginProblem(good) && bad.every((b) => claudeCode.loginProblem({ ...good, ...b })),
    "an API key, a Console login, another provider or no login is refused");
  process.env.ANTHROPIC_API_KEY = process.env.ANTHROPIC_AUTH_TOKEN = TOKEN;
  expect(!Object.keys(claudeCode.environment()).some((k) => /ANTHROPIC|KEY|AUTH/.test(k)), "API keys in the environment are not passed on");
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_AUTH_TOKEN;

  console.log("\nWhat Claude Code adds to the prompt");
  expect(added.smolcade === added.phaser, "it is the same for both engines", JSON.stringify(added, null, 1));
  // The same with this user's own home folder. The token stays the pretend one.
  model.requests.length = 0;
  model.script = () => finish;
  await attempt("own-home", { env: { ...env, HOME: homedir() } });
  const sent = JSON.stringify(model.requests);
  const file = join(homedir(), ".claude/CLAUDE.md");
  const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n").map((l) => l.trim()).filter((l) => l.length > 20) : [];
  expect(!lines.some((l) => sent.includes(JSON.stringify(l).slice(1, -1))), `nothing from this user's own CLAUDE.md is sent (${lines.length} lines looked for)`);
  const own = addedTo(model.requests[0], prompt("catch", "smolcade")).added.join("\n");
  console.log("      | " + own.replace(/[\w.+-]+@[\w-]+\.[\w-]+/g, "(email address)").trim().replaceAll("\n", "\n      | "));

  model.requests.length = 0;
  await new Promise((resolve) => {
    const args = ["-p", "hello", "--model", SETTINGS.model];
    const plain = { ...env, PATH: "/usr/bin:/bin", TMPDIR: tmpdir() };
    execFile(client.command, args, { env: plain, cwd: mkdtempSync(join(temp, "plain-")), timeout: 30_000 }, resolve).stdin.end();
  });
  expect(JSON.stringify(model.requests).includes("PLANTED instructions") && existsSync(marker), "control: without our settings, the planted things do get in");
  model.close();
}

export async function runners(tools) {
  console.log("\nAttempts run through Claude Code, against a pretend model on this computer");
  await throughClaudeCode(tools);
}

export async function apiRunner(tools) {
  console.log("\nAttempts run through the API client, against a pretend model of its own");
  await throughApi(tools);
}
