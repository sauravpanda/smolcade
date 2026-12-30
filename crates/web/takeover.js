// "Take over from here": sends a game as a link. Whoever opens it watches the same game again,
// and can take the controls at any moment. From there it is their game, and they can send that.
//
// The link holds the seed and what was pressed (tape.js), after the #, so no server gets to see
// it. A game switches this on with `takeOver` in games.js. Nothing here knows a game.

import { pickSeed } from "./smolcade.js";
import { Hand, MOST_TICKS, pack, Tape, unpack, versionOf } from "./tape.js";

const SECOND = 60; // ticks
const COUNT = 3 * SECOND;
const JUMP = 5 * SECOND;
const BEFORE_END = 10 * SECOND;
// From the end of a game to our panel, so that the game can show its own end.
const SHOW_END = 1.5 * SECOND;
const SPEEDS = [1, 2, 4, 8];
// How long the work of one picture may take, for jumping and for looking ahead.
const JUMP_MS = 12;
const AHEAD_MS = 6;
// The same while the game stands still, where nobody sees a slow picture.
const AHEAD_STILL_MS = 30;
// Moments of a replay that are kept to jump to, and how much memory they may take.
const MOST_MOMENTS = 30;
const MOST_MEMORY = 64e6;
// Discord takes 2,000 characters in a message, Telegram 4,096.
const FITS_ALL = 1900;
const FITS_MOST = 4000;
// A thumb that is still shooting must not press what appears under it.
const SETTLE_MS = 500;

const PREFIX = "#t=";

const minutes = (ticks) => {
  const seconds = Math.floor(ticks / SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

function make(tag, { data = {}, ...values } = {}, ...children) {
  const element = Object.assign(document.createElement(tag), values);
  Object.assign(element.dataset, data);
  element.append(...children);
  return element;
}
const button = (text, onclick, values = {}) =>
  make("button", { type: "button", textContent: text, onclick, data: { ownKeys: "press" }, ...values });

// The value at a place such as "match.sides.1.health". Lists count from 1, as in Lua.
function look(state, place) {
  let value = state;
  for (const part of place.replace("{person}", state.person).split(".")) {
    const key = Array.isArray(value) ? part - 1 : part;
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, key)) return undefined;
    value = value[key];
  }
  return value;
}

// What was reached, as [{ label, value, text }].
function resultOf(rules, state) {
  return (rules.result ?? []).flatMap(([label, place, other, words]) => {
    let value = look(state, place);
    if (other) {
      const wanted = look(state, other);
      if (value === undefined || value === null || wanted === undefined || wanted === null) return [];
      value = Number(value === wanted);
    }
    if (typeof value !== "number") return [];
    return [{ label, value, text: words ? words[value] : String(Math.round(value)) }];
  });
}
// "Score 12, Wave 3", or "Lost, Health left 0".
const inWords = (result) => result.map(({ label, value, text }) => (text === String(Math.round(value)) ? `${label} ${text}` : text)).join(", ");

async function addStyles() {
  const link = make("link", { rel: "stylesheet", href: new URL("takeover.css", import.meta.url).href });
  await new Promise((done) => {
    link.onload = link.onerror = done;
    document.head.append(link);
  });
}

// `load` starts the game a second time, to look ahead in a replay. Returns the guide for
// `play` in player.js. The page calls its `start` once the buttons are there.
export async function setUp({ game, load, wasm, title, rules }) {
  await addStyles();
  const version = versionOf(wasm, game.sources);
  const byId = (id) => document.getElementById(id);
  const [stage, canvas] = [byId("stage"), byId("screen")];
  const { size } = game.scene();

  // "watch", "count" (3, 2, 1), "play", or "stop" if there is nothing to show.
  let mode = "play";
  let paused = false;
  let seed = 0;
  let tape = new Tape();
  let from = 0; // the tick at which the game that counts began: there may be older ones on the tape
  let turns = [];
  let at = 0;
  let hand = new Hand();
  let markButtons = () => {};

  // The game from the link, if there is one, and what is known about it.
  let link = null;
  let first = null; // { result, over }: how it ended
  let next = null;
  let goal = null; // the tick to jump to
  let speed = 1;
  let countdown = 0;
  let kept = null; // the moment of taking over, to try again from it

  // How the game that is being played goes.
  let begun = false;
  let overAt = null;
  let endShown = false;
  let finished = null; // the length and the hash when it ended

  // ---- What is on the page

  const status = make("p", { id: "take-status", role: "status" });
  const pauseButton = button("Pause", () => showPause(), { id: "take-pause" });
  byId("back").append(pauseButton);

  const dialog = make("dialog", { id: "take-dialog", data: { ownKeys: "all" } });
  dialog.setAttribute("aria-labelledby", "take-title");
  // Escape does what the first way out does.
  let onCancel = null;
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    onCancel?.();
  });
  // Some browsers let a second Escape close it all the same.
  dialog.addEventListener("close", () => dialog.open || onCancel?.());

  const time = make("span", { id: "take-time" });
  const slider = make("input", { type: "range", id: "take-slider", min: 0, value: 0, step: 1, data: { ownKeys: "all" } });
  slider.setAttribute("aria-label", "Moment of the game");
  const marks = make("div", { id: "take-marks" });
  const back = button("\u22125 s", () => jump(at - JUMP));
  back.setAttribute("aria-label", "5 seconds back");
  const forward = button("+5 s", () => jump(at + JUMP));
  forward.setAttribute("aria-label", "5 seconds forward");
  const playButton = button("Pause", () => {
    if (paused && at >= tape.ticks) jump(from);
    paused = !paused;
    showBar();
  });
  const speedButton = button("1\u00d7", () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    showBar();
  });
  const takeButton = button("Take over", () => takeOver(), { id: "take-over" });
  const watching = make(
    "div", { id: "take-watching" },
    make("span", { className: "take-who", textContent: "Replay" }), time,
    make("div", { id: "take-line" }, slider, marks),
    make("div", { id: "take-buttons", role: "group", ariaLabel: "Replay" }, back, playButton, forward, speedButton), takeButton,
  );
  const mineText = make("span");
  const mine = make("div", { id: "take-mine" }, make("span", { className: "take-who", textContent: "You are playing" }), mineText);
  const bar = make("section", { id: "take-bar", hidden: true, ariaLabel: "Who is playing" }, watching, mine);

  const number = make("strong");
  const overlay = make(
    "div", { id: "take-count", hidden: true },
    make("span", { textContent: "Your hands on the controls" }), number, button("Not yet", () => stopCount()),
  );
  const finger = make("div", { id: "take-finger", hidden: true });
  stage.after(bar);
  document.body.append(overlay, finger, status, dialog);

  slider.addEventListener("input", () => jump(from + Number(slider.value)));
  slider.addEventListener("keydown", (event) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -2, PageUp: 2 }[event.key];
    if (!by) return;
    event.preventDefault();
    jump(at + by * JUMP);
  });
  window.addEventListener("keydown", (event) => {
    if (dialog.open || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === "Escape" && mode === "count") stopCount();
    if (event.code === "KeyP" && !event.repeat) {
      if (mode === "play") showPause();
      if (mode === "watch") playButton.click();
    }
  });
  // Another link in the same tab is another game.
  window.addEventListener("hashchange", () => location.hash.startsWith(PREFIX) && location.reload());

  // A panel over the game, which stands still meanwhile. `actions` are [label, what it does];
  // the first is the main one. Everything is set as text, never as HTML.
  function ask({ heading, body = [], actions, cancel }) {
    paused = true;
    onCancel = cancel;
    const h2 = make("h2", { id: "take-title", textContent: heading, tabIndex: -1 });
    const buttons = actions.map(([label, act], i) => button(label, act, { className: i ? "" : "take-main" }));
    dialog.replaceChildren(h2, ...body, make("div", { className: "take-actions" }, ...buttons));
    const wasOpen = dialog.open;
    if (!wasOpen) {
      dialog.classList.add("settling");
      setTimeout(() => dialog.classList.remove("settling"), SETTLE_MS);
      dialog.showModal();
    }
    // Not a button, or a key that is still held for shooting would press it.
    h2.focus({ preventScroll: true });
  }
  function close() {
    onCancel = null;
    dialog.close();
    paused = false;
    // So that Space is a button of the game again.
    document.activeElement?.blur();
  }
  const text = (words) => make("p", { textContent: words });

  function results(rows) {
    const names = rows[0][1].map(({ label }) => label);
    const cell = (tag, scope, words) => make(tag, { scope, textContent: words });
    return make(
      "table", {},
      make("thead", {}, make("tr", {}, make("td"), ...names.map((name) => cell("th", "col", name)))),
      make("tbody", {}, ...rows.map(([who, result]) =>
        make("tr", {}, cell("th", "row", who), ...result.map((entry) => make("td", { textContent: entry.text }))))),
    );
  }

  function showBar() {
    document.body.dataset.hands = mode === "play" ? "you" : "replay";
    document.body.classList.toggle("with-bar", link !== null);
    bar.hidden = link === null;
    const own = mode === "play";
    // Both keep their place, so that the game does not jump when the hands change.
    watching.inert = own;
    mine.inert = !own;
    watching.classList.toggle("away", own);
    mine.classList.toggle("away", !own);
    pauseButton.classList.toggle("away", !own);
    playButton.textContent = paused ? "Play" : "Pause";
    speedButton.textContent = `${speed}\u00d7`;
    speedButton.setAttribute("aria-label", `Speed: ${speed} times`);
    if (own && kept) {
      const before = first?.result.length ? ` Before you: ${inWords(first.result)}.` : "";
      mineText.textContent = `You took over at ${minutes(kept.tick - from)}.${before}`;
    }
  }

  function showTime() {
    // While it jumps, where it will be, or the slider would run away from the finger.
    const now = minutes((goal ?? at) - from);
    slider.value = (goal ?? at) - from;
    const words = `${now} / ${minutes(tape.ticks - from)}`;
    if (time.textContent === words) return;
    time.textContent = words;
    slider.setAttribute("aria-valuetext", `${now} of ${minutes(tape.ticks - from)}`);
  }

  function showMarks() {
    slider.max = tape.ticks - from;
    marks.replaceChildren(...turns.map((tick) => {
      const mark = make("span", { title: `Somebody took over at ${minutes(tick - from)}` });
      mark.style.setProperty("--at", (tick - from) / Math.max(1, tape.ticks - from));
      return mark;
    }));
  }

  // What the replay holds: the buttons on the screen, and a ring where it points.
  function showHands([buttons, x, y] = [0, -1, -1]) {
    markButtons(buttons);
    finger.hidden = x < 0;
    if (x < 0) return;
    const box = canvas.getBoundingClientRect();
    finger.style.translate = `${box.left + (x / size[0]) * box.width}px ${box.top + (y / size[1]) * box.height}px`;
  }

  // ---- Watching

  function step() {
    const run = next();
    game.tick(run[0], run[1] < 0 ? null : [run[1], run[2]]);
    at++;
    return run;
  }

  function jump(tick) {
    goal = Math.max(from, Math.min(tape.ticks, tick));
  }

  // Looks ahead in a second copy of the game: keeps moments to jump to, checks that the game
  // ends as it did when it was recorded, and finds out what was reached.
  function lookAhead() {
    let [copy, asked, tick, over] = [null, false, 0, null];
    let every = 0;
    const own = link;
    const read = own.tape.from(0);
    const moments = [];
    return {
      moments,
      run() {
        if (!asked) {
          asked = true;
          load().then((loaded) => {
            loaded.restart(BigInt(own.seed));
            copy = loaded;
          }).catch(fail);
        }
        if (!copy || first) return;
        const until = performance.now() + (paused ? AHEAD_STILL_MS : AHEAD_MS);
        while (performance.now() < until) {
          if (tick === own.from || (every && tick > own.from && (tick - own.from) % every === 0)) {
            const moment = copy.save();
            if (!every) {
              const count = Math.max(3, Math.min(MOST_MOMENTS, Math.floor(MOST_MEMORY / moment.memory.length)));
              every = Math.max(JUMP, Math.ceil((own.tape.ticks - own.from) / count));
            }
            moments.push({ tick, moment });
          }
          if (tick === own.tape.ticks) return settle(copy, over);
          const [buttons, x, y] = read();
          copy.tick(buttons, x < 0 ? null : [x, y]);
          tick++;
          if (rules.over && tick % 6 === 0) {
            if (!look(copy.state(), rules.over)) over = null;
            else over ??= tick;
          }
        }
      },
    };
  }
  let ahead = null;

  // The whole link was played, by the copy or in front of the player.
  function settle(played, over) {
    if (first) return;
    if (played.hash() !== link.hash) throw new Error("The final state differs.");
    first = { result: resultOf(rules, played.state()), over };
    showBar();
    onSettled?.();
  }
  let onSettled = null;

  // A link that does not play out as recorded. Never goes on as if nothing happened.
  function fail(error) {
    console.warn(error);
    ahead = null;
    if (mode === "stop" || mode === "play") return;
    mode = "stop";
    overlay.hidden = true;
    showHands();
    sayBroken("different");
  }

  function whyNot(reason) {
    return {
      broken: "This link is broken. Maybe a part got lost on the way: a link has to be copied whole.",
      version: `This link was made with an older version of ${title}. It would not play out the same, so it cannot be shown.`,
      different: "This link did not play out as it was recorded, so it was stopped.",
    }[reason];
  }
  function sayBroken(reason) {
    ask({ heading: "This game cannot be shown", body: [text(whyNot(reason))], actions: [[`Play ${title} yourself`, newGame]], cancel: newGame });
  }

  function travel() {
    const moment = ahead?.moments.findLast(({ tick }) => tick <= goal);
    if (goal < at || (moment && moment.tick > at)) {
      if (moment) game.restore(moment.moment);
      else game.restart(BigInt(seed));
      at = moment?.tick ?? 0;
      next = tape.from(at);
    }
    const until = performance.now() + JUMP_MS;
    while (at < goal && performance.now() < until) step();
    if (at >= goal) goal = null;
  }

  function watch(due, input) {
    if (goal !== null) {
      input.forget();
      travel();
      showHands();
      showTime();
      return true;
    }
    if (dialog.open) {
      input.forget();
      return false;
    }
    const { buttons, pointer } = input.next();
    if (buttons || pointer) {
      takeOver();
      return false;
    }
    if (paused) return false;
    const until = performance.now() + JUMP_MS;
    let run;
    for (let i = due * speed; i > 0 && at < tape.ticks && performance.now() < until; i--) run = step();
    if (run) showHands(run);
    showTime();
    if (at >= tape.ticks) endOfReplay();
    return due > 0;
  }

  function showLink() {
    const { result } = first ?? {};
    const theirs = (rows) => (rows.length ? `Their result: ${inWords(rows)}` : "The link is fine.");
    const reached = text(result ? theirs(result) : "Checking the link\u2026");
    reached.className = "take-reached";
    onSettled = () => {
      reached.textContent = theirs(first.result);
    };
    const go = () => {
      close();
      showBar();
      say("You are watching a replay. Take over whenever you like.");
    };
    const times = turns.length === 1 ? "once" : `${turns.length} times`;
    const others = turns.length ? ` It was already taken over ${times}.` : "";
    ask({
      heading: `Somebody sent you a game of ${title}`,
      body: [text(`Watch it played again. Take over at any moment, and from there it is your game.${others}`), reached],
      actions: [["Watch", go], ["New game", newGame]],
      cancel: go,
    });
  }

  function endOfReplay() {
    paused = true;
    // The copy may still be on its way. The game on the screen is just as good.
    if (!first) settle(game, rules.over && look(game.state(), rules.over) ? at : null);
    showBar();
    showHands();
    const { over, result } = first;
    const start = Math.max(from, (over ?? at) - BEFORE_END);
    const seconds = Math.round(((over ?? at) - start) / SECOND);
    const take = over === null
      ? ["Play on from here", () => { close(); takeOver(); }]
      : [`Take over ${seconds} seconds before the end`, () => { close(); jump(start); takeOver(); }];
    const stay = () => {
      close();
      paused = true;
      showBar();
    };
    ask({
      heading: over === null ? "This is where they stopped" : "This is how it ended for them",
      body: result.length ? [results([["They", result]])] : [],
      actions: [
        take,
        ["Watch again", () => { close(); jump(from); showBar(); }],
        ["Choose another moment", stay],
      ],
      cancel: stay,
    });
  }

  const say = (words) => (status.textContent = words);

  // ---- Taking over

  function takeOver() {
    if (mode !== "watch") return;
    mode = "count";
    paused = false;
    countdown = COUNT;
    document.activeElement?.blur();
    number.textContent = "3";
    overlay.hidden = false;
    showHands();
    say("You take over in 3 seconds.");
  }

  function stopCount() {
    overlay.hidden = true;
    mode = "watch";
    paused = true;
    // After a try of one's own, back to the game from the link.
    ({ tape, from, turns } = link);
    next = tape.from(at);
    document.activeElement?.blur();
    showBar();
    showTime();
    say("You are watching again. The replay is paused.");
  }

  function count(due, input) {
    // What is pressed now should be held when it starts, but not count as a new press.
    input.forget();
    if (goal !== null) {
      travel();
      showTime();
      return true;
    }
    countdown -= due;
    const seconds = String(Math.max(1, Math.ceil(countdown / SECOND)));
    if (number.textContent !== seconds) number.textContent = seconds;
    if (countdown > 0) return false;
    kept = { tick: at, moment: game.save() };
    begin();
    return false;
  }

  // From here, or from here once more, the person plays.
  function begin() {
    overlay.hidden = true;
    mode = "play";
    paused = false;
    tape = link.tape.cut(kept.tick);
    turns = [...link.turns, kept.tick].slice(-50);
    from = link.from;
    resetPlay(kept.tick);
    showBar();
    say("You are playing.");
  }

  function resetPlay(tick) {
    at = tick;
    hand = new Hand();
    begun = tick > 0;
    [overAt, endShown, finished] = [null, false, null];
  }

  function tryAgain() {
    close();
    game.restore(kept.moment);
    mode = "count";
    countdown = COUNT;
    number.textContent = "3";
    overlay.hidden = false;
    at = kept.tick;
  }

  // ---- Playing

  function newGame() {
    if (dialog.open) close();
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    link = first = kept = ahead = onSettled = null;
    [mode, paused, goal] = ["play", false, null];
    overlay.hidden = true;
    seed = pickSeed(location.search);
    canvas.dataset.seed = seed;
    game.restart(BigInt(seed));
    [tape, turns, from] = [new Tape(), [], 0];
    resetPlay(0);
    showHands();
    showBar();
  }

  function playOn(due, input) {
    if (paused) {
      input.forget();
      return false;
    }
    for (let i = 0; i < due; i++) {
      const [buttons, x, y] = hand.next(input.next());
      game.tick(buttons, x < 0 ? null : [x, y]);
      at++;
      if (at <= MOST_TICKS) tape.add(buttons, x, y);
      if (at % 6 === 0) follow();
    }
    if (overAt !== null && !endShown && at - overAt >= SHOW_END) {
      endShown = true;
      finished = { ticks: tape.ticks, hash: game.hash(), result: resultOf(rules, game.state()) };
      showEnd();
    }
    return due > 0;
  }

  // Notices when a game begins and ends.
  function follow() {
    if (!rules.over && !rules.begun) return;
    const state = game.state();
    const on = rules.begun ? Boolean(look(state, rules.begun)) : true;
    const over = Boolean(rules.over && look(state, rules.over));
    // Its own "play again" goes on in the same recording, and the replay starts from there.
    if ((on && !begun) || (overAt !== null && !over && on)) {
      from = at;
      turns = [];
      kept = null;
      mineText.textContent = "This game is all yours.";
    }
    begun = on;
    if (!over) [overAt, endShown, finished] = [null, false, null];
    else overAt ??= at;
  }

  const newGameAction = () => ["New game", newGame];
  const resume = () => {
    close();
    showBar();
  };

  function showPause() {
    if (mode !== "play" || dialog.open) return;
    const again = kept ? [[`Again from ${minutes(kept.tick - from)}`, tryAgain]] : [];
    ask({
      heading: "Paused",
      body: [text("Send this game, and somebody else can take over from any moment of it."), openFile()],
      actions: [["Go on", resume], ["Send this game", send], ...again, newGameAction()],
      cancel: resume,
    });
  }

  function showEnd() {
    const mineNow = finished.result;
    const before = kept && first?.result;
    const both = before?.length && before.length === mineNow.length;
    let heading = "Your game is over";
    if (both) {
      const i = mineNow.findIndex(({ value }, n) => Math.round(value) !== Math.round(before[n].value));
      heading = i < 0 ? "Exactly as far as they got" : mineNow[i].value > before[i].value ? "You got further" : "They got further";
    }
    const rows = both ? [["They", before], ["You", mineNow]] : [["You", mineNow]];
    ask({
      heading,
      body: [
        ...(mineNow.length ? [results(rows)] : []),
        text(kept
          ? `You took over at ${minutes(kept.tick - from)}. Can somebody do better from there?`
          : "Send it, and somebody else can take over from any moment of it."),
      ],
      actions: [
        [kept ? "Send yours on" : "Send this game", send],
        ...(kept ? [[`Again from ${minutes(kept.tick - from)}`, tryAgain]] : []),
        newGameAction(), ["Close", resume],
      ],
      cancel: resume,
    });
  }

  // ---- Sending

  function send() {
    const leave = finished ? showEnd : () => { close(); showPause(); };
    const goBack = ["Back", leave];
    if (at > MOST_TICKS) {
      return ask({
        heading: "This game is too long to send",
        body: [text(`Only games of up to ${MOST_TICKS / SECOND / 60} minutes can be sent.`)],
        actions: [goBack], cancel: leave,
      });
    }
    const end = finished ?? { ticks: tape.ticks, hash: game.hash() };
    if (end.ticks <= from || (rules.begun && !begun)) return ask({ heading: "Start a game first, then send it", actions: [goBack], cancel: leave });
    const code = pack({ version, seed, hash: end.hash, tape: tape.cut(end.ticks), from, turns });
    const page = new URL(location.href);
    page.searchParams.delete("seed"); // the link holds its own
    page.hash = "";
    const address = `${page.href}${PREFIX}${code}`;
    const long = address.length.toLocaleString("en");

    if (address.length > FITS_MOST) {
      const file = URL.createObjectURL(new Blob([address], { type: "text/plain" }));
      const save = () => make("a", { href: file, download: `${title.toLowerCase().replace(/\W+/g, "-")}.smolcade.txt` }).click();
      return ask({
        heading: "Too long for a link",
        body: [
          text(`This game takes ${long} characters, and many apps take no more than 4,000. Sending only its last part cannot work: a replay has to begin at the start.`),
          text("You can save it as a file. To watch it, press Pause in the game and choose the file there."),
        ],
        actions: [["Save as a file", save], goBack], cancel: leave,
      });
    }

    const field = make("textarea", { value: address, readOnly: true, rows: 3, ariaLabel: "The link", onfocus: () => field.select() });
    const done = make("p", { className: "take-done", role: "status" });
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(address);
        done.textContent = "Copied. Paste it anywhere.";
      } catch {
        field.focus();
        done.textContent = "Copy the marked text above.";
      }
    };
    const data = { title: `Take over my game of ${title}`, url: address };
    const canShare = Boolean(navigator.share && (!navigator.canShare || navigator.canShare(data)));
    const share = async () => {
      try {
        await navigator.share(data);
      } catch (error) {
        // Closing the sheet is not an error.
        if (error.name !== "AbortError") await copy();
      }
    };
    const note = address.length > FITS_ALL ? " Discord may refuse it: messages there end at 2,000." : "";
    ask({
      heading: "The whole game is in this link",
      body: [field, text(`${long} characters.${note} It goes only to those you send it to.`), done],
      actions: [...(canShare ? [["Share", share]] : []), ["Copy the link", copy], goBack],
      cancel: leave,
    });
    // At once, as the press on "Send" allows it now.
    if (canShare && matchMedia("(pointer: coarse)").matches) share();
    else copy();
  }

  function openFile() {
    const back = () => {
      close();
      showPause();
    };
    const input = make("input", { type: "file", accept: ".txt,text/plain" });
    input.addEventListener("change", async () => {
      const [file] = input.files;
      if (!file) return;
      const words = file.size > 300_000 ? "" : await file.text();
      // The game that is being played goes on if the file is of no use.
      open(words.trim().split(PREFIX)[1] ?? "", (reason) =>
        ask({ heading: "This file cannot be opened", body: [text(whyNot(reason).replace(/link/g, "file"))], actions: [["Back", back]], cancel: back }));
    });
    return make("label", { className: "take-file" }, make("span", { textContent: "Open a saved game" }), input);
  }

  // ---- Opening a link

  function open(code, onBad) {
    let opened;
    try {
      opened = unpack(code, version, size);
    } catch (error) {
      return onBad(error.reason ?? "broken");
    }
    if (dialog.open) close();
    link = opened;
    ({ seed, tape, from, turns } = link);
    canvas.dataset.seed = seed;
    [mode, first, kept, at, goal, speed] = ["watch", null, null, 0, from, 1];
    game.restart(BigInt(seed));
    next = tape.from(0);
    ahead = lookAhead();
    showMarks();
    showTime();
    showBar();
    showLink();
  }

  return {
    hasLink: location.hash.startsWith(PREFIX),
    // `mark` shows on the page which buttons a replay holds.
    start(mark) {
      markButtons = mark;
      if (location.hash.startsWith(PREFIX)) {
        mode = "stop";
        open(location.hash.slice(PREFIX.length), sayBroken);
      } else newGame();
    },
    run(due, input) {
      if (mode === "play") {
        // Still looks ahead, for what the first player reached.
        if (ahead && !first) tryTo(() => ahead.run());
        return playOn(due, input);
      }
      if (mode === "stop") {
        input.forget();
        return false;
      }
      return tryTo(() => {
        ahead?.run();
        if (mode === "stop") return false;
        return mode === "count" ? count(due, input) : watch(due, input);
      });
    },
  };

  function tryTo(action) {
    try {
      return action();
    } catch (error) {
      fail(error);
      return false;
    }
  }
}
