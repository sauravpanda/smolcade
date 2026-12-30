// Uses "Take over from here" as a person would, in headless Chromium: by finger at 390 x 844 and
// 844 x 390, by mouse and keys at 1280 x 800. Checks the page and the links, and takes pictures.
//
//     node experiments/take-over/browser.mjs [part ...]      default all: arena-phone, arena-desk,
//                                                            shooter-phone, shooter-desk, shooter-sideways, bad
//
// The pictures go to target/take-over.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { unpack } from "../../crates/web/tape.js";
import { serve, sleep, startChrome } from "./chrome.mjs";
import { native, root, toSteps } from "./common.mjs";

const folder = join(root, "target/take-over");
const only = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const PHONE = { width: 390, height: 844, scale: 2, touch: true };
const SIDEWAYS = { width: 844, height: 390, scale: 2, touch: true };
const SEED = 1;
const DESK = { width: 1280, height: 800 };
// The slow ones first.
const JOBS = [
  { name: "arena", window: PHONE, label: "phone" },
  { name: "arena", window: DESK, label: "desk" },
  { name: "shooter", window: PHONE, label: "phone" },
  { name: "shooter", window: DESK, label: "desk" },
  { name: "shooter", window: SIDEWAYS, label: "sideways" },
];

const server = await serve(root);
const chrome = await startChrome();
const DIALOG = (words) => `document.querySelector("#take-dialog[open] h2")?.textContent.startsWith(${JSON.stringify(words)})`;
const box = (page) => page.run(`JSON.stringify(document.getElementById("screen").getBoundingClientRect())`);

// Where a place of the game is in the window.
const inGame = (page, x, y) => page.run(`(() => {
  const b = document.getElementById("screen").getBoundingClientRect();
  const [w, h] = ${JSON.stringify(page.size)};
  return [b.x + (${x} / w) * b.width, b.y + (${y} / h) * b.height];
})()`);

async function tapGame(page, x, y) {
  const at = await inGame(page, x, y);
  if (page.touch) {
    await page.fingers("touchStart", [at]);
    await sleep(60);
    await page.fingers("touchEnd", []);
  } else {
    await page.mouse("mousePressed", ...at);
    await sleep(60);
    await page.mouse("mouseReleased", ...at);
  }
  await sleep(120);
}

// Every button can be reached, and none covers the game or another one.
async function checkLayout(page, where) {
  const problems = await page.run(`(() => {
    const shown = [...document.querySelectorAll("button, #take-slider, #back a")].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest("[inert]"));
    const game = document.getElementById("screen").getBoundingClientRect();
    const boxes = shown.map((e) => [e.textContent || e.id, e.getBoundingClientRect(), e]);
    const over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    return boxes.flatMap(([name, b], i) => [
      ...(b.left < 0 || b.top < 0 || b.right > innerWidth + 0.5 || b.bottom > innerHeight + 0.5 ? [name + " is outside"] : []),
      ...(over(b, game) ? [name + " covers the game"] : []),
      ...boxes.slice(i + 1).filter(([, other]) => over(b, other)).map(([other]) => name + " covers " + other),
    ]);
  })()`);
  assert.deepEqual(problems, [], where);
}

async function check(page, address, name) {
  const version = await page.run(`(async () => {
    const [{ versionOf }, { loadGame }, { WASM }] = await Promise.all(["tape", "smolcade", "paths"].map((f) => import("/crates/web/" + f + ".js")));
    const get = async (path) => (await fetch("/games/${name}/" + path)).text();
    const wasm = await (await fetch(new URL(WASM, location.origin + "/crates/web/"))).arrayBuffer();
    return versionOf(wasm, (await loadGame(wasm, await get("game.json"), await get("main.lua"), 1n, get)).sources);
  })()`);
  const link = unpack(new URL(address).hash.slice(3), version, page.size);
  const { hash } = await native(name, ["--seed", link.seed, "--ticks", link.tape.ticks, "--input", toSteps(link.tape)]);
  assert.equal(link.hash, hash, `${name}: not the same as native`);
  return link;
}

async function use({ name, window: size, label }) {
  const id = `${name}-${label}`;
  const open = async (url) => Object.assign(await chrome.open(url, size), { size: name === "arena" ? [480, 360] : [320, 180], touch: size.touch });
  const shot = async (page, what) => writeFile(join(folder, `${id}-${what}.png`), await page.picture());

  // The first player: starts, moves a little, and loses.
  const one = await open(`${server.address}/crates/web/play.html?game=${name}&seed=${SEED}`);
  await one.until(`document.getElementById("take-pause")?.checkVisibility()`, 90);
  await one.run(`navigator.share = async (data) => { window.shared = data.url; }`);
  await sleep(500);
  await checkLayout(one, `${id}, playing`);
  if (name === "arena") {
    await tapGame(one, 68, 195); // "You"
    await tapGame(one, 240, 322); // FIGHT
  }
  if (size.touch) {
    const up = await one.middle(`document.querySelector("[data-button=up]")`);
    const at = await inGame(one, 60, 150);
    await one.fingers("touchStart", [up, at]);
    for (let i = 0; i < 20; i++) {
      await one.fingers("touchMove", [up, [at[0] + i * 6, at[1] - (i % 7)]]);
      await sleep(40);
    }
    await one.fingers("touchEnd", []);
  } else {
    await one.key("down", "ArrowUp");
    await one.key("down", "Space", " ");
    await sleep(800);
    await one.key("up", "ArrowUp");
    // Still shooting when the end comes: that must not press a button of the panel.
  }
  await one.until(DIALOG("Your game is over"), 150);
  await sleep(700);
  if (!size.touch) await one.key("up", "Space", " ");
  assert.ok(await one.run(DIALOG("Your game is over")));
  await shot(one, "1-end");
  await one.press("Send this game");
  await one.until(`document.querySelector("#take-dialog textarea")`);
  const address = await one.run(`document.querySelector("#take-dialog textarea").value`);
  if (size.touch) assert.equal(await one.run("window.shared"), address, "the share sheet did not get the link");
  else await one.until(`document.querySelector(".take-done").textContent.startsWith("Copied")`);
  await shot(one, "2-link");
  const first = await check(one, address, name);
  assert.equal(first.turns.length, 0);
  assert.equal(first.seed, SEED);
  assert.equal(new URL(address).searchParams.get("seed"), null, "a link needs no other seed");

  // The second player: watches, jumps, and takes over.
  const two = await open(address);
  await two.until(`document.querySelector(".take-reached")?.textContent.startsWith("Their result")`, 120);
  await shot(two, "3-opened");
  await two.press("Watch");
  await sleep(1200);
  await checkLayout(two, `${id}, watching`);
  await shot(two, "4-watching");
  assert.equal(await two.run("document.body.dataset.hands"), "replay");
  await two.press("1\u00d7");
  await two.press("Pause");
  const seconds = () => two.run(`(([, m, s]) => m * 60 + Number(s))(document.getElementById("take-time").textContent.match(/^(\\d+):(\\d+)/))`);
  const before = await seconds();
  await two.press("+5 s");
  await sleep(400);
  assert.equal(await seconds(), Math.min(before + 5, Math.floor((first.tape.ticks - first.from) / 60)));
  await two.press("\u22125 s");
  await sleep(400);
  assert.ok(Math.abs((await seconds()) - before) <= 1);
  if (!size.touch) {
    await two.run(`document.getElementById("take-slider").focus()`);
    await two.key("down", "ArrowRight");
    await two.key("up", "ArrowRight");
    await sleep(300);
    assert.ok((await seconds()) >= before + 4, "the slider has its own arrow keys");
    await two.run("document.activeElement.blur()");
  }
  const still = await box(two);
  // By touching a control, or by a key.
  if (size.touch) {
    const left = await two.middle(`document.querySelector("[data-button=left]")`);
    await two.fingers("touchStart", [left]);
    await sleep(100);
    await two.fingers("touchEnd", []);
  } else {
    await two.key("down", "ArrowLeft");
    await two.key("up", "ArrowLeft");
  }
  await two.until(`!document.getElementById("take-count").hidden`);
  await two.press("Not yet");
  await two.until(`document.getElementById("take-count").hidden && document.body.dataset.hands === "replay"`);
  await two.press("Take over");
  await two.until(`document.querySelector("#take-count strong").textContent === "2"`);
  await shot(two, "5-count");
  await two.until(`document.body.dataset.hands === "you"`);
  await sleep(500);
  assert.equal(await box(two), still, "the game moved when the hands changed");
  await checkLayout(two, `${id}, taken over`);
  await shot(two, "6-yours");
  await two.until(DIALOG("You got further") + "||" + DIALOG("They got further") + "||" + DIALOG("Exactly"), 150);
  await sleep(600);
  await shot(two, "7-both");
  await two.run(`navigator.share = async (data) => { window.shared = data.url; }`);
  await two.press("Send yours on");
  await two.until(`document.querySelector("#take-dialog textarea")`);
  const passed = await two.run(`document.querySelector("#take-dialog textarea").value`);
  const second = await check(two, passed, name);
  assert.equal(second.turns.length, 1);

  // The third one sees both of them, to the end.
  const three = await open(passed);
  await three.until(`document.querySelector(".take-reached")?.textContent.startsWith("Their result")`, 120);
  await three.press("Watch");
  assert.equal(await three.run(`document.querySelectorAll("#take-marks span").length`), 1);
  await three.run(`(() => { const s = document.getElementById("take-slider"); s.value = s.max - 30; s.dispatchEvent(new Event("input")); })()`);
  await three.until(DIALOG("This is how it ended"), 60);
  await sleep(600);
  await shot(three, "8-their-end");
  await three.press("Take over");
  await three.until(`document.body.dataset.hands === "you"`);
  for (const page of [one, two, three]) {
    assert.deepEqual(page.errors, []);
    await page.close();
  }
  console.log(`${id}: fine. Links of ${address.length} and ${passed.length} characters for ${Math.round(first.tape.ticks / 60)} and ${Math.round(second.tape.ticks / 60)} seconds`);
}

async function bad() {
  const at = `${server.address}/crates/web/play.html?game=shooter`;
  const cases = {
    "cut off": ["#t=03T6qPyPFp6PG6L4hYJ", "This link is broken"],
    html: ["#t=<img src=x onerror=document.title='bad'>", "This link is broken"],
    huge: [`#t=${"z".repeat(1_000_000)}`, "This link is broken"],
  };
  for (const [what, [hash, words]] of Object.entries(cases)) {
    const page = await chrome.open(at + hash, PHONE);
    await page.until(`document.querySelector("#take-dialog[open]")?.textContent.includes(${JSON.stringify(words)})`);
    if (what === "cut off") await writeFile(join(folder, "broken.png"), await page.picture());
    assert.equal(await page.run(`document.querySelectorAll("img").length`), 0);
    await page.press("Play Shooter yourself");
    await page.until(`document.body.dataset.hands === "you" && location.hash === ""`);
    assert.deepEqual(page.errors, [], what);
    await page.close();
  }
  // Made with the right tools, but with another final state, or for another version.
  const page = await chrome.open(at, PHONE);
  await page.until(`document.getElementById("take-pause")?.checkVisibility()`, 90);
  const forge = (version, hash) => page.run(`(async () => {
    const [{ pack, Tape, versionOf }, { loadGame }, { WASM }] = await Promise.all(["tape", "smolcade", "paths"].map((f) => import("/crates/web/" + f + ".js")));
    const get = async (path) => (await fetch("/games/shooter/" + path)).text();
    const wasm = await (await fetch(new URL(WASM, location.origin + "/crates/web/"))).arrayBuffer();
    const right = versionOf(wasm, (await loadGame(wasm, await get("game.json"), await get("main.lua"), 1n, get)).sources);
    const tape = new Tape();
    tape.add(1, -1, -1, 600);
    return "#t=" + pack({ version: ${version} ?? right, seed: 1, hash: "${hash}", tape });
  })()`);
  for (const [version, words] of [["null", "did not play out"], ['"0123456789ab"', "older version of Shooter"]]) {
    const other = await chrome.open(at + (await forge(version, "0123456789abcdef")), PHONE);
    await other.until(`document.querySelector("#take-dialog[open]")?.textContent.includes(${JSON.stringify(words)})`, 60);
    await other.press("Play Shooter yourself");
    await other.until(`document.body.dataset.hands === "you"`);
    await other.close();
  }
  await page.close();
  console.log("Broken, forged and old links: fine");
}

try {
  // Three at a time: a page that gets no processor time is a slow game, not a test.
  const parts = [...JOBS.map((job) => [`${job.name}-${job.label}`, () => use(job)]), ["bad", bad]];
  const jobs = parts.filter(([part]) => !only.length || only.includes(part)).map(([, job]) => job);
  await Promise.all([1, 2, 3].map(async () => {
    while (jobs.length) await jobs.shift()();
  }));
  console.log(`Pictures in ${folder}`);
} finally {
  await chrome.close();
  server.close();
}
