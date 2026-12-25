import { tools } from "../../lib/score.mjs";
import { Steps, chooser, must, endsWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

export const shape = {
  steps: "number", points: "number", served: "number", lost: "number", streak: "number", hand: "string", belt: "string", board: "string",
  pans: ["string", "string"], plates: ["string", "string"], seats: ["string", "string", "string"], queue: "string", over: "boolean", won: "boolean",
};

const EVERY = 12;
const DISHES = { toast: ["Tb", 4, 40], eggroll: ["Eb", 5, 40], salad: ["TT", 6, 45], burger: ["MTb", 8, 55], feast: ["EMTb", 12, 70] };
const CUSTOMERS = { 2: "toast", 6: "eggroll", 18: "burger", 30: "salad", 42: "toast", 54: "feast", 64: "eggroll", 74: "burger", 84: "toast", 92: "feast", 100: "salad", 108: "burger" };
const BELT = "btm.betbt.mb";
const COOK = { m: [10, 20, "M"], e: [6, 14, "E"] };
const sorted = (parts) => [...parts].sort().join("");

/** Rectangle of every place, by the letter used in the scripts below. */
const PLACES = {
  A: [10, 16, 92, 36], B: [114, 16, 92, 36], C: [218, 16, 92, 36], t: [10, 60, 40, 40], p: [62, 60, 40, 40], q: [114, 60, 40, 40],
  u: [166, 60, 40, 40], v: [218, 60, 40, 40], x: [270, 60, 40, 40], h: [140, 106, 40, 24],
};
for (let n = 0; n < 10; n++) PLACES[n] = [10 + 30 * n, 138, 30, 30];

export class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, points: 0, served: 0, lost: 0, streak: 0, hand: "", belt: Array(10).fill("."), next: 0, board: null, pans: [null, null],
      plates: [{ parts: "", missing: 0 }, { parts: "", missing: 0 }], seats: [null, null, null], queue: [], over: false, won: false,
    });
  }
  touch(place) {
    const { seen, hand } = this;
    if (this.over || this.won) return;
    if (place >= "0" && place <= "9") {
      if (this.belt[place] === ".") return;
      if (hand) return void seen.add("belt with a full hand");
      this.hand = this.belt[place];
      this.belt[place] = ".";
    } else if (place === "t") {
      if (hand === "t" && this.board === null) [this.hand, this.board] = ["", 0];
      else if (!hand && this.board === 5) [this.hand, this.board] = ["T", null];
      else if (!hand && this.board !== null) seen.add("a tomato is not chopped yet");
      else if (hand && this.board !== null) seen.add("the board is taken");
      else if (hand) seen.add("wrong food for the board");
    } else if (place === "p" || place === "q") {
      const i = "pq".indexOf(place), pan = this.pans[i];
      if (!pan && COOK[hand]) [this.pans[i], this.hand] = [{ kind: hand, time: 0 }, ""];
      else if (!pan && hand) seen.add("wrong food for a pan");
      else if (pan && hand) seen.add("the pan is taken");
      else if (pan && this.cooked(pan) === pan.kind) seen.add("food is not ready yet");
      else if (pan) {
        this.hand = this.cooked(pan);
        this.pans[i] = null;
        seen.add(`takes ${this.hand}`);
      }
    } else if (place === "u" || place === "v") {
      const plate = this.plates["uv".indexOf(place)];
      if (plate.missing) seen.add("the plate is missing");
      else if (!hand && plate.parts) [this.hand, plate.parts, plate.missing] = [`dish:${plate.parts}`, "", 6];
      else if (hand && !"bMET".includes(hand)) seen.add(hand.length > 1 ? "a dish cannot be put back" : "raw food for a plate");
      else if (hand && plate.parts.length === 4) seen.add("the plate is full");
      else if (hand) [plate.parts, this.hand] = [plate.parts + hand, ""];
    } else if (place === "x" && hand) {
      if (!this.points) seen.add("no points to lose");
      this.points = Math.max(0, this.points - 1);
      this.hand = "";
    } else if (place >= "A" && place <= "C" && hand) {
      const seat = this.seats["ABC".indexOf(place)];
      if (!hand.startsWith("dish:")) return void seen.add("food without a plate for a seat");
      if (!seat) return void seen.add("a dish for a free seat");
      if (seat.eats) return void seen.add(this.streak ? "a dish for an eating customer during a streak" : "a dish for an eating customer");
      const [parts, price] = DISHES[seat.dish];
      if (sorted(hand.slice(5)) === parts) {
        if (hand.slice(5) !== parts && [...hand.slice(5)].reverse().join("") !== parts) seen.add("parts in another order");
        this.streak++;
        if (this.streak > 3) seen.add("a long streak");
        this.points += price + Math.floor(seat.patience / 10) + Math.min(3, this.streak);
        this.served++;
        this.hand = "";
        this.seats["ABC".indexOf(place)] = { eats: 4 };
        seen.add(`serves ${seat.dish}`);
      } else {
        if (sorted(new Set(hand.slice(5))) === sorted(new Set(parts))) seen.add(hand.length - 5 > parts.length ? "a part too many" : "a part too few");
        if (this.streak) seen.add("a refusal ends the streak");
        if (seat.patience <= 10) seen.add("a refusal leaves 1 patience", "a part too many", "a part too few", "a dish for an eating customer during a streak");
        seat.patience = Math.max(1, seat.patience - 10);
        this.streak = 0;
        seen.add("refused");
      }
    }
  }
  cooked({ kind, time }) {
    const [ready, burnt, letter] = COOK[kind];
    return time >= burnt ? "x" : time >= ready ? letter : kind;
  }
  step() {
    if (this.over || this.won) return;
    const { seen } = this;
    const n = ++this.steps;
    for (const pan of this.pans) if (pan) pan.time++;
    const smoke = this.pans.some((pan) => pan && this.cooked(pan) === "x");
    if (this.board !== null && this.board < 5) {
      if (this.hand) this.board && seen.add("chopping stands still");
      else this.board++;
    }
    for (const plate of this.plates) if (plate.missing) plate.missing--;
    if (n % 2 === 0) {
      if (this.belt.pop() !== ".") seen.add("food falls off the belt");
      this.belt.unshift(BELT[this.next++ % 12]);
    }
    let gone = 0;
    this.seats.forEach((seat, i) => {
      if (!seat) return;
      if (seat.eats) {
        if (!--seat.eats) this.seats[i] = null;
        return;
      }
      seat.patience -= smoke ? 2 : 1;
      if (smoke) seen.add("smoke");
      if (seat.patience > 0) return;
      this.seats[i] = null;
      this.lost++;
      if (this.streak) seen.add("a lost customer ends the streak");
      this.streak = 0;
      if (gone++) seen.add("one after the other");
      this.seats.forEach((other, k) => {
        if (!other || other.eats) return;
        seen.add(k < i ? "makes an earlier seat angry" : "makes a later seat angry");
        if (other.patience < 6) seen.add("anger leaves 1 patience");
        other.patience = Math.max(1, other.patience - 5);
      });
    });
    if (CUSTOMERS[n]) this.queue.push(CUSTOMERS[n]);
    for (let i = 0; i < 3; i++) {
      if (this.seats[i] || !this.queue.length) continue;
      if (CUSTOMERS[n] === undefined) seen.add("somebody waited in the queue");
      const dish = this.queue.shift();
      this.seats[i] = { dish, patience: DISHES[dish][2] };
    }
    if (this.queue.length) seen.add("a queue");
    if (this.lost >= 3) this.over = true;
    else if (n >= 108 && !this.queue.length && this.seats.every((s) => !s)) this.won = true;
  }
}

export const view = (m) => ({
  steps: m.steps, points: m.points, served: m.served, lost: m.lost, streak: m.streak, hand: m.hand, belt: m.belt.join(""),
  board: m.board === null ? "" : m.board === 5 ? "T" : `t,${m.board}`,
  pans: m.pans.map((pan) => (!pan ? "" : m.cooked(pan) === "x" ? "x" : `${m.cooked(pan)},${pan.time}`)),
  plates: m.plates.map((plate) => (plate.missing ? `-,${plate.missing}` : plate.parts)),
  seats: m.seats.map((seat) => (!seat ? "" : seat.eats ? `eats,${seat.eats}` : `${seat.dish},${seat.patience}`)), queue: m.queue.join(" "),
  over: m.over, won: m.won,
});

/**
 * In a script, each word is one step and each character is a touch before it, by the letters of PLACES:
 * A B C are the seats, t the board, p q the pans, u v the plates, x the bin and digits the belt. A dot is no touch.
 */
const WIN = ". . 0u . 0t . . . . tu uA 0v 0p . 0t . . . pv vB tu 7p 2t 3u . . . . . . tv pu uA 2t . . . . tv vB 1t . 9u . . tu uA 2t . . . . . . tu 4p 2t 8u . . 0q . . . 8v pu qu uA . . . . . . tu 2p 7t 9u . . . . . . uC 0q . . . . pu qv vB tu 9t 6u uA . 2p tv 7t . 7u . . tu 8t . pu 0p . tv vA 6t . pu uC . tv 8p 5t 7v . . . . . . . pv vB . . .";
const REFUSALS = ". . 0u . 0t . . . . tu 0u uA AA x2 51 Cp 1t 0u 6q . . p1 uu AC AC Bt v4 2t vB CA BA";
const COOKING = ". . 0u . 74 v0 33 u3 t . 70 pv 3p 0q t2 uu px 49 2t . pq uB 3u 03 qu x t2 vv A9 85 t3 uq 6p x3 vq";
const CHOPPING = ". B6 q6 0t pt 6u 10 tt . 4 uA 9x 1v Av tx";
const ANGER = ". q 0 q u 0 t 3 . . 0 v v x C u x v t t v 4 p B 6 1 q 6 t 9 t 7 5 u 5 0 1 v C 7 v C 6 B";
const WILD = ". Ap 0p u A0 v3 1t 5 5 8 0x 0t uu u8 A1 pp 1B At 6A 62 q2 qu Cp 05 u6 uB 1v tv 50 t Aq 5v 3u 6v AB A3 x6 ux B7 tv qt t5 tv p5 3t vx . . . tp pu 4q ut 6v . 9v q C7 tu uu B5 . t xp x6 tq uB 76 pp t5 t8 Cv vA 5x 4x 5u uB q 8x p2 83 AB u5 u9 tB u0 Cp 5t C1 A6 Cx 8x vp u1 qx uA 2C tv 1v 24 p0 t9 0u 4v pB . 5 . xt ut pu uA 1u 4t v3 p . 7C qt CB tu 39 t8 1v 4 . . 8 qx x1 q9 5 4x vx 79 xp pv xt x7 A1 t9 v9 qv . t 88 tC 65 v3 p8 qx 8t 89 u q . q0 v6";
const LOOKS = ". 1u p8 2B 0A 9t 2A 89 02 9v 39 0u B7 tu 7p vp 8t qp 06 6B xu A4 16 6p 85 u0 4t 24 pq p4 u1 vu Ax 1p x9 2B vv 5t xu A3 qv Aq CA 6x 98 ut qA uA qA xp p1";
const PICTURES = [23, 28, 30, 32, 42, 45, 47, 48, 49, 51];

const centre = (place) => [PLACES[place][0] + PLACES[place][2] / 2, PLACES[place][1] + PLACES[place][3] / 2];
const at = (place) => `@${centre(place)}`;
const touch = (place) => ({ name: `touching ${NAMES[place] ?? `belt square ${place}`}`, input: at(place), change: (m) => m.touch(place) });
const NAMES = { A: "seat 1", B: "seat 2", C: "seat 3", t: "the board", p: "pan 1", q: "pan 2", u: "plate 1", v: "plate 2", x: "the bin", h: "the hand" };

const start = async (g) => {
  const t = new Steps(g, new Model(), view, EVERY);
  await t.start();
  return t;
};
/** Touches some places, one after the other, and waits for the next step. */
const turn = (t, places = "") => t.step({ presses: [...places].map(touch) });
const play = async (t, script) => {
  for (const word of script.split(" ")) {
    if (t.model.over || t.model.won) return;
    await turn(t, word === "." ? "" : word);
  }
};
const proves = (t, ...events) => events.forEach((e) => must(t.model.seen.has(e), `never: ${e}`));
/** Starts a new game with a. The answer comes right after the start, so that the steps stay in time with the requests. */
const again = async (t) => {
  must(t.model.over || t.model.won, "the game goes on");
  t.model.restart();
  t.done.push("a");
  t.compare(await t.g.step(3, "a"));
};
/** After the end, an empty hand must not take food that is still on the belt. */
const touchesNothing = async (t) => {
  const { belt, hand, over, won } = t.model;
  const n = belt.findIndex((food) => food !== ".");
  must((over || won) && !hand && n >= 0, "a touch on the belt would do nothing anyway");
  t.done.push(`touching belt square ${n} after the end`);
  t.compare(await t.g.step(5, at(n)));
};
/** Waits until this food is on the belt, takes it, and touches one more place. */
const fetch = async (t, food, then = "") => {
  for (let i = 0; !t.model.belt.includes(food); i++) {
    must(i < 30, `no ${food} comes`);
    await turn(t);
  }
  await turn(t, t.model.belt.lastIndexOf(food) + then);
};

export const checks = {
  async "starts empty, and steps every 12 ticks"(g) {
    await start(g);
    const states = await g.trace(120);
    const when = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(when.length >= 8 && when.slice(1).every((x, i) => Math.abs(x - when[i] - EVERY) <= 1), `there should be a step every ${EVERY} ticks`);
  },
  async "moves the belt, and takes food from it"(g) {
    const t = await start(g);
    await t.run(9);
    await turn(t, "01");
    await turn(t, "3h");
    await turn(t, "x");
    await turn(t, "4");
    await turn(t, "5x");
    await t.run(22);
    proves(t, "belt with a full hand", "food falls off the belt", "no points to lose");
  },
  async "is lost with 3 lost customers, and a starts a new game"(g) {
    const t = await start(g);
    await t.run(80);
    must(t.model.over, "the game goes on");
    proves(t, "a queue", "somebody waited in the queue", "one after the other", "makes an earlier seat angry", "makes a later seat angry", "anger leaves 1 patience");
    await touchesNothing(t);
    t.compare(await g.step(20));
    await again(t);
    await turn(t, "0"); // before the first step, when the belt is still empty
    await t.run(2);
    await turn(t, "0u");
    await t.run(5);
  },
  async "cooks and burns food, and smoke makes customers angry"(g) {
    const t = await start(g);
    await play(t, COOKING);
    proves(t, "smoke", "takes x", "takes M", "takes E", "food is not ready yet", "the pan is taken", "wrong food for a pan");
    while (!t.model.over) await turn(t);
    await again(t);
    await t.run(1);
    await fetch(t, "e", "p");
    await fetch(t, "m", "q");
    await t.run(21);
    must(view(t.model).pans.every((pan) => pan === "x"), "the food did not burn");
  },
  async "chops only while the hand is empty"(g) {
    const t = await start(g);
    await play(t, CHOPPING);
    proves(t, "chopping stands still", "a tomato is not chopped yet", "the board is taken", "wrong food for the board");
    await turn(t, "x");
    await t.run(4);
    await turn(t, "tu");
  },
  async "fills plates with up to 4 parts, and replaces them after 6 steps"(g) {
    const t = await start(g);
    await t.run(1);
    for (let i = 0; i < 5; i++) await fetch(t, "b", "u");
    await turn(t, "v");
    await turn(t, "u");
    await turn(t, "vu");
    await turn(t, "x");
    await fetch(t, "t", "v");
    await turn(t, "xu");
    await t.run(6);
    proves(t, "the plate is full", "a dish cannot be put back", "the plate is missing", "raw food for a plate");
  },
  async "refuses wrong dishes"(g) {
    const t = await start(g);
    await play(t, REFUSALS);
    proves(t, "refused", "a refusal ends the streak", "a refusal leaves 1 patience", "a part too many", "a part too few", "a dish for an eating customer during a streak");
    await t.run(3);
  },
  async "lets a lost customer end the streak"(g) {
    const t = await start(g);
    await play(t, ANGER);
    proves(t, "a lost customer ends the streak", "one after the other");
  },
  async "counts a touch once, where it starts"(g) {
    const t = await start(g);
    await turn(t, "0"); // before the first step, when nothing is there yet
    t.done.push("touching belt square 0 and staying there until food comes");
    await t.step({ hold: at(0) });
    await t.step({ hold: at(0) });
    must(t.model.belt[0] === "b", "no food came");
    await t.run(1); // lets go
    await fetch(t, "b");
    t.model.touch("u");
    t.done.push("touching plate 1 and staying there");
    await t.step({ hold: at("u") });
    await t.step({ hold: at("u") });
    must(t.model.belt[0] !== "." || t.model.belt[1] !== ".", "no food to slide to");
    await t.step({ hold: at(t.model.belt[0] !== "." ? 0 : 1) });
    await t.run(1);
    await turn(t, "u");
  },
  async "is won when all customers are served"(g) {
    const t = await start(g);
    await play(t, WIN);
    must(t.model.won && t.model.served === 12, "the script does not win");
    proves(t, "a long streak", "parts in another order", "serves toast", "serves eggroll", "serves salad", "serves burger", "serves feast");
    await touchesNothing(t);
    t.compare(await g.step(20));
    await again(t);
    await t.run(8);
  },
  async "follows every rule in a long wild game"(g) {
    const t = await start(g);
    await play(t, WILD);
    must(t.model.over || t.model.won, "the game goes on");
    await again(t);
    const { pick, chance } = chooser(5);
    await t.run(1);
    for (let i = 0; i < 60 && !t.model.over; i++) {
      const food = t.model.belt.flatMap((f, n) => (f === "." ? [] : [n]));
      await turn(t, [chance(0.6) && food.length ? pick(food) : pick([..."tpquvxABC"]), pick([..."ttppqquuvvxABC"])].join(""));
    }
  },
  async "stays over if a was already down when the game ended"(g) {
    const t = await start(g);
    await endsWhileHeld(t, "a", EVERY);
    await again(t);
    await t.run(3);
  },
  async "draws every place as it is"(g) {
    const t = await start(g);
    const looks = {};
    const picture = async () => {
      const look = await g.look();
      const m = t.model, v = view(m);
      const note = (group, kind, [x, y, w, h]) => {
        const seen = look(x + w / 2, y + h / 2, w, h);
        looks[group] ??= new Map();
        const other = looks[group].get(seen);
        assert(!other || other === kind, `${group}: ${kind} should look different from ${other}, step ${m.steps}`);
        looks[group].set(seen, kind);
      };
      note("the hand", m.hand.length > 1 ? "a dish" : m.hand || "empty", PLACES.h);
      m.belt.forEach((food, n) => note("the belt", food === "." ? "an empty square" : food, PLACES[n]));
      note("the board", v.board === "" ? "empty" : v.board === "T" ? "chopped" : "not chopped yet", PLACES.t);
      m.pans.forEach((pan, i) => {
        const cooked = pan && m.cooked(pan);
        note("a pan", !pan ? "empty" : cooked === "x" ? "burnt food" : cooked === pan.kind ? "food that is not ready" : "food that is ready", PLACES["pq"[i]]);
      });
      m.plates.forEach((plate, i) => note("a plate", plate.missing ? "missing" : plate.parts ? `with ${sorted(plate.parts)}` : "without parts", PLACES["uv"[i]]));
      m.seats.forEach((seat, i) => note("a seat", !seat ? "free" : seat.eats ? "eating" : `waiting for ${seat.dish} with patience ${seat.patience}`, PLACES["ABC"[i]]));
      note("the text at the top", `${m.points} points and ${m.lost} lost`, [0, 0, 320, 16]);
    };
    const words = LOOKS.split(" ");
    for (const [i, word] of words.entries()) {
      await play(t, word);
      if (PICTURES.includes(i + 1)) await picture();
    }
    const kinds = Object.entries({ "the hand": 10, "the belt": 5, "the board": 3, "a pan": 4 });
    for (const [group, n] of kinds) must(new Set(looks[group].values()).size === n, `not every look of ${group}`);
    for (const kind of ["missing", "without parts"]) must([...looks["a plate"].values()].includes(kind), `no plate ${kind}`);
    for (const kind of ["free", "eating"]) must([...looks["a seat"].values()].includes(kind), `no seat ${kind}`);
  },
};
