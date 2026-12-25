import { tools } from "../../lib/score.mjs";
import { Twin, apart, byKind, chooser, must, endsWhileHeld, restartWhileHeld } from "../../lib/twin.mjs";
const { assert, same } = tools;

const square = ["number", "number"];
export const shape = { steps: "number", score: "number", snake: { listOf: square }, food: square, over: "boolean", won: "boolean" };

const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };
const WALLS = [[6, 1], [6, 2], [5, 6], [9, 5]].map(String);
const PORTALS = [[9, 1], [2, 6]];
const FOOD = [[7, 4], [7, 0], [1, 1], [10, 6], [4, 3], [11, 2], [3, 7], [8, 3]];
const centre = ([c, r]) => [50 + 20 * c, 28 + 20 * r];

class Model {
  constructor() {
    this.seen = new Set();
    this.restart();
  }
  restart() {
    Object.assign(this, {
      steps: 0, score: 0, snake: [[3, 4], [2, 4], [1, 4]], dir: "right", queue: [], next: 1, food: FOOD[0], eaten: 0, grow: 0, over: false, won: false,
    });
  }
  copy() {
    return Object.assign(Object.create(Model.prototype), this, { seen: new Set(), queue: [...this.queue] });
  }
  press(dir) {
    const last = this.queue.at(-1) ?? this.dir;
    if (this.queue.length === 2) this.seen.add("third press");
    else if (dir !== last && dir !== OPPOSITE[last]) this.queue.push(dir);
  }
  step() {
    if (this.over || this.won) return;
    this.steps++;
    this.dir = this.queue.shift() ?? this.dir;
    const [dc, dr] = STEP[this.dir];
    const [c, r] = this.snake[0];
    let head = [(c + dc + 12) % 12, (r + dr + 8) % 8];
    if (Math.abs(head[0] - c) + Math.abs(head[1] - r) > 1) this.seen.add("around the edge");
    const portal = PORTALS.findIndex((p) => String(p) === String(head));
    if (portal >= 0) {
      head = PORTALS[1 - portal];
      this.seen.add("portal");
    }
    const eats = String(head) === String(this.food);
    let grow = this.grow;
    if (eats) grow += (this.eaten + 1) % 4 === 0 ? 2 : 1;
    const body = grow ? this.snake : this.snake.slice(0, -1);
    if (!grow && String(head) === String(this.snake.at(-1))) this.seen.add("into the last square");
    if (WALLS.includes(String(head)) || body.some((s) => String(s) === String(head))) {
      this.seen.add(WALLS.includes(String(head)) ? "wall" : "itself");
      this.over = true;
      return;
    }
    this.grow = Math.max(0, grow - 1);
    this.snake = [head, ...body];
    if (eats) {
      this.eaten++;
      this.score += this.eaten % 4 === 0 ? 3 : 1;
      while (this.snake.some((s) => String(s) === String(FOOD[this.next % 8]))) {
        this.next++;
        this.seen.add("covered place");
      }
      this.food = FOOD[this.next++ % 8];
    }
    if (this.snake.length >= 12) this.won = true;
  }
}

const view = ({ steps, score, snake, food, over, won }) => ({ steps, score, snake, ...(!won && { food }), over, won });
const twin = (g) => new Twin(g, new Model(), view);
const press = (dir) => ({ input: dir, change: (m) => m.press(dir) });
const restart = { input: "a", change: (m) => (m.over || m.won) && m.restart() };

/** The first press of the shortest safe way to the food. */
function wayToFood(model) {
  const seen = new Set();
  let edge = [{ m: model.copy(), first: null }];
  for (let depth = 0; depth < 30 && edge.length; depth++) {
    const next = [];
    for (const { m, first } of edge) for (const dir of Object.keys(STEP)) {
      if (dir === OPPOSITE[m.dir]) continue;
      const after = m.copy();
      after.press(dir);
      after.step();
      if (after.over) continue;
      if (after.eaten > model.eaten || after.won) return first ?? dir;
      const key = String(after.snake[0]);
      if (!seen.has(key)) next.push({ m: after, first: first ?? dir });
      seen.add(key);
    }
    edge = next;
  }
  return Object.keys(STEP).find((dir) => {
    const after = model.copy();
    after.press(dir);
    after.step();
    return !after.over;
  }) ?? "up";
}
async function win(t) {
  for (let i = 0; i < 250 && !t.model.won && !t.model.over; i++) await t.step({ presses: [press(wayToFood(t.model))] });
  must(t.model.won, "the bot did not win");
}
async function steps(t, ...turns) {
  for (const turn of turns) await t.step({ presses: turn.split(" ").filter(Boolean).map(press) });
}

function checkDrawing(g, { food, snake }) {
  const names = { [food]: "the food" };
  for (const wall of WALLS) names[wall] = "a wall";
  for (const portal of PORTALS) names[portal] = "a portal";
  snake.forEach((s, i) => (names[s] = i ? "the snake" : "the head"));
  const squares = Array.from({ length: 96 }, (_, i) => [i % 12, Math.floor(i / 12)]);
  return apart(g, byKind(squares, (s) => names[s] ?? "an empty square", centre), 12);
}

export const checks = {
  async "starts in place, and steps every 15 ticks"(g) {
    const t = twin(g);
    await t.start();
    const states = await g.trace(100);
    const at = states.flatMap((s, i) => (i && s.steps !== states[i - 1].steps ? [i] : []));
    assert(at.length >= 6 && at.slice(1).every((x, i) => Math.abs(x - at[i] - 15) <= 1), "there should be a step every 15 ticks");
  },
  async "moves, eats and grows"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, "", "", "", "", "", "up", "", "right");
    must(t.model.score === 1, "ate nothing");
  },
  async "remembers two presses and ignores the wrong ones"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, "left", "right", "up left", "", "", "down right", "", "", "up down", "", "");
    await steps(t, "left left", "", "up right", "", "");
  },
  async "crashes into walls and into itself, and starts again with a"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, "", "", "", "up", "");
    must(t.model.seen.has("wall") && t.model.over, "no wall");
    const s = await g.step(40, "right");
    same([s.steps, s.over], [t.model.steps, true], "steps and over while over");
    await t.act(restart, 3, 2);
    await steps(t, "", "", "", "", "down left", "up", "");
    // A snake of 5 or more can bite itself.
    while (t.model.snake.length < 6 && !t.model.over) await steps(t, wayToFood(t.model));
    for (let i = 0; i < 8 && !t.model.over; i++) await steps(t, ["up", "left", "down", "right"][(["up", "left", "down", "right"].indexOf(t.model.dir) + 1) % 4]);
    must(t.model.over, "never bit itself");
  },
  async "goes around the edge and through both portals"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, "down", "", "left", "", "");
    must(t.model.seen.has("portal") || t.model.seen.has("around the edge"), "no portal or edge");
    const { pick } = chooser(11);
    for (let i = 0; i < 120 && !(t.model.seen.has("portal") && t.model.seen.has("around the edge")); i++) {
      const safe = Object.keys(STEP).filter((dir) => {
        const after = t.model.copy();
        after.press(dir);
        after.step();
        return !after.over;
      });
      await steps(t, safe.length ? pick(safe) : "");
      if (t.model.over || t.model.won) await t.act(restart, 3, 2);
    }
    must(t.model.seen.has("portal") && t.model.seen.has("around the edge"), "no portal or edge");
  },
  async "is won at 12 squares, and starts again with a"(g) {
    const t = twin(g);
    await t.start();
    await win(t);
    await g.step(40);
    await t.act(restart, 3, 2);
    await steps(t, "up", "", "");
  },
  async "forgets old presses in a new game"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, "", "", "up", "", "right down");
    must(t.model.over && t.model.queue.length === 1, "no crash with a press left over");
    await t.act(restart, 3, 2);
    await steps(t, "", "");
  },
  async "leaves out food places under the snake, and removes the old snake"(g) {
    const t = twin(g);
    await t.start();
    let plan;
    for (let seed = 1; !plan; seed++) {
      must(seed < 20000, "no such game found");
      const { pick, chance } = chooser(seed), m = new Model(), done = [];
      while (!m.over && !m.won && done.length < 80 && !m.seen.has("covered place")) {
        done.push(chance(0.5) ? wayToFood(m) : pick(Object.keys(STEP)));
        m.press(done.at(-1));
        m.step();
      }
      if (m.seen.has("covered place") && !m.over && !m.won) plan = done;
    }
    await steps(t, ...plan);
    must(t.model.seen.has("covered place") && t.model.snake.length > 5, "no place was covered");
    const circle = ["up", "left", "down", "right"];
    for (let i = 0; i < 40 && !t.model.over; i++) await steps(t, circle[(circle.indexOf(t.model.dir) + 1) % 4]);
    must(t.model.over, "never bit itself");
    await t.act(restart, 3, 2);
    await checkDrawing(g, t.model);
  },
  async "ignores buttons that were already down when a game ends or starts"(g) {
    const t = twin(g);
    await t.start();
    await steps(t, "", "", "", "up"); // to a wall
    await endsWhileHeld(t, "a", 15);
    await restartWhileHeld(t, "up");
    await steps(t, "", "", "");
  },
  async "draws the walls, the portals, the food, the snake and the score"(g) {
    const t = twin(g);
    await t.start();
    await checkDrawing(g, t.model);
    assert((await g.drawn(160, 9, 320, 18)) > 0.0005, "the score should be drawn above the field");
    await g.redraws([160, 9, 320, 18], async () => {
      while (t.model.score < 2) await steps(t, wayToFood(t.model));
    }, "the score");
    await checkDrawing(g, t.model);
  },
};
