const ROWS = 12, LAST_X = 18, GOAL = 1500;
const COLOURS = ["R", "G", "B", "Y"];
const ROW_KINDS = "RGBYRGBYRGBYrbX#";
const LOOKS = {
  R: 0xff4d4d, G: 0x2dc653, B: 0x4361ee, Y: 0xffd60a, r: 0x9d6b6b, b: 0x6c7a9c, "#": 0x8d99ae, X: 0xff9f1c, "*": 0xffffff, "!": 0xf72585,
};
// Each move: how x and y change
const UL = [-1, -1], UR = [1, -1], L = [-2, 0], R = [2, 0];
const MOVES = [null, [UL, L], [UL], [UL, UL, UR], [UL, UR], [UR, UR, UL], [UR], [UR, R]];

const px = (x) => 90 + 7 * x;
const py = (y) => 16 + 12 * y;
const id = (x, y) => x + "," + y;
const neighbours = ({ x, y }) => [
  { x: x - 1, y: y - 1 }, { x: x + 1, y: y - 1 }, { x: x - 2, y }, { x: x + 2, y }, { x: x - 1, y: y + 1 }, { x: x + 1, y: y + 1 },
];

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.pen = this.add.graphics();
    this.info = this.add.text(4, 12, "", { fontSize: "10px", color: "#ffffff", lineSpacing: 4 });
    this.bWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    this.held = { a: true, b: true };
    this.field = new Map(); // from "x,y" to { x, y, kind }
    this.topShifted = true;
    this.rowNumber = 3;
    this.shotNumber = 5;
    this.counted = 0;
    this.basketWay = 1;
    this.waiting = 0;
    this.flying = null;
    this.falling = [];
    Object.assign(state, { steps: 0, score: 0, misses: 0, caught: 0, prizes: 0, aim: 4, basket: 0, over: false, won: false });
    for (let i = 0; i < 5; i++) this.addRow();
    state.loaded = this.drawBubble();
    state.next = this.drawBubble();
  }

  isShifted(y) {
    return y % 2 === 0 ? this.topShifted : !this.topShifted;
  }

  at(place) {
    return this.field.get(id(place.x, place.y));
  }

  put(x, y, kind) {
    this.field.set(id(x, y), { x, y, kind });
  }

  addRow() {
    const old = [...this.field.values()];
    this.field.clear();
    for (const { x, y, kind } of old) if (y < ROWS - 1) this.put(x, y + 1, kind);
    this.topShifted = !this.topShifted;
    for (let x = this.topShifted ? 1 : 0; x <= LAST_X; x += 2) {
      this.rowNumber = (this.rowNumber * 13 + 7) % 64;
      this.put(x, 0, ROW_KINDS[Math.floor(this.rowNumber / 4)]);
    }
  }

  drawBubble() {
    if (state.prizes > 0) {
      state.prizes--;
      return "!";
    }
    this.counted++;
    if (this.counted % 6 === 0) return "*";
    const kinds = new Set([...this.field.values()].map((bubble) => bubble.kind.toUpperCase()));
    let colours = COLOURS.filter((colour) => kinds.has(colour));
    if (colours.length === 0) colours = COLOURS;
    this.shotNumber = (this.shotNumber * 21 + 17) % 100;
    return colours[Math.floor(this.shotNumber * colours.length / 100)];
  }

  step() {
    const down = { left: this.keys.left.isDown, right: this.keys.right.isDown, a: this.keys.a.isDown, b: this.keys.b.isDown };
    const pressed = { a: down.a && !this.held.a, b: down.b && !this.held.b };
    this.held = down;
    state.steps++;

    const wanted = state.basket + this.basketWay;
    if (wanted < 0 || wanted > 14) this.basketWay = -this.basketWay;
    state.basket += this.basketWay;

    this.moveFalling();

    if (down.left && !down.right) state.aim = Math.max(1, state.aim - 1);
    if (down.right && !down.left) state.aim = Math.min(7, state.aim + 1);

    if (pressed.b) [state.loaded, state.next] = [state.next, state.loaded];

    if (this.flying) {
      this.moveFlying();
    } else {
      this.waiting++;
      if (pressed.a || this.waiting === 40) this.fire();
    }

    if ([...this.field.values()].some((bubble) => bubble.y === ROWS - 1)) state.over = true;
    else if (state.score >= GOAL) state.won = true;
  }

  moveFalling() {
    for (const bubble of this.falling) {
      bubble.y++;
      if (bubble.y < ROWS) continue;
      if (bubble.x < state.basket || bubble.x > state.basket + 4) {
        state.score += 10;
        continue;
      }
      state.score += 50;
      state.caught++;
      if (state.caught % 5 === 0) state.prizes++;
    }
    this.falling = this.falling.filter((bubble) => bubble.y < ROWS);
  }

  fire() {
    let x = 9;
    if (!this.isShifted(ROWS - 1)) x = state.aim <= 4 ? 8 : 10;
    this.flying = { x, y: ROWS - 1, kind: state.loaded, moves: MOVES[state.aim], count: 0, side: 1 };
    this.waiting = 0;
    state.loaded = state.next;
    state.next = this.drawBubble();
  }

  moveFlying() {
    const bubble = this.flying;
    for (let i = 0; i < 2; i++) {
      const [dx, dy] = bubble.moves[bubble.count % bubble.moves.length];
      let x = bubble.x + dx * bubble.side;
      if (x < 0 || x > LAST_X) {
        bubble.side = -bubble.side;
        x = bubble.x + dx * bubble.side;
      }
      const y = bubble.y + dy;
      if (y < 0 || this.at({ x, y })) {
        this.flying = null;
        this.land(bubble);
        return;
      }
      bubble.x = x;
      bubble.y = y;
      bubble.count++;
    }
  }

  // The bubble at `start`, if it had this colour, and all of the colour that hang together with it
  group(start, colour) {
    const found = new Map([[id(start.x, start.y), start]]);
    for (const place of found.values()) { // also visits what is added on the way
      for (const next of neighbours(place)) {
        if (this.at(next)?.kind === colour) found.set(id(next.x, next.y), next);
      }
    }
    return found;
  }

  land({ x, y, kind }) {
    const start = { x, y };
    if (kind === "*") {
      const sizes = COLOURS.map((colour) => this.group(start, colour).size);
      kind = COLOURS[sizes.indexOf(Math.max(...sizes))];
    }
    this.put(x, y, kind);

    let popped = new Map();
    if (kind === "!") {
      this.popAround(popped, start);
    } else {
      const group = this.group(start, kind);
      if (group.size >= 3) popped = group;
    }

    if (popped.size === 0) {
      state.misses++;
      if (state.misses === 4) {
        state.misses = 0;
        this.addRow();
      }
      return;
    }

    for (const place of popped.values()) { // also visits what the blasters add
      for (const next of neighbours(place)) {
        if (this.at(next)?.kind === "X") this.popAround(popped, next);
      }
    }
    for (const place of popped.keys()) this.field.delete(place);
    state.score += 10 * popped.size;

    for (const place of popped.values()) {
      for (const next of neighbours(place)) {
        const bubble = this.at(next);
        if (bubble) bubble.kind = bubble.kind.toUpperCase();
      }
    }
    this.dropLoose();
  }

  // Adds a place and all the bubbles next to it
  popAround(popped, place) {
    for (const p of [place, ...neighbours(place)]) {
      if (this.at(p) && !popped.has(id(p.x, p.y))) popped.set(id(p.x, p.y), p);
    }
  }

  dropLoose() {
    const all = [...this.field.values()].sort((p, q) => p.y - q.y || p.x - q.x);
    const hanging = new Set(all.filter((bubble) => bubble.y === 0));
    for (const bubble of hanging) {
      for (const next of neighbours(bubble)) if (this.at(next)) hanging.add(this.at(next));
    }
    for (const bubble of all) {
      if (hanging.has(bubble)) continue;
      this.field.delete(id(bubble.x, bubble.y));
      this.falling.push(bubble);
    }
  }

  publish() {
    const name = (bubble) => `${bubble.kind}:${bubble.x},${bubble.y}`;
    state.field = Array.from({ length: ROWS }, (_, y) => {
      let row = "";
      for (let x = this.isShifted(y) ? 1 : 0; x <= LAST_X; x += 2) row += this.at({ x, y })?.kind ?? ".";
      return row;
    });
    state.flying = this.flying ? name(this.flying) : "";
    state.falling = this.falling.map(name).join(" ");
    this.draw();
  }

  draw() {
    const { pen } = this;
    const box = (x, y, w, h, color) => pen.fillStyle(color).fillRect(x - w / 2, y - h / 2, w, h);
    pen.clear();
    for (const bubble of [...this.field.values(), ...this.falling]) box(px(bubble.x), py(bubble.y), 10, 10, LOOKS[bubble.kind]);
    if (this.flying) box(px(this.flying.x), py(this.flying.y), 10, 10, LOOKS[this.flying.kind]);
    box(153, 172, 10, 10, LOOKS[state.loaded]);
    box(60, 172, 10, 10, LOOKS[state.next]);
    box(104 + 7 * state.basket, 160, 38, 8, 0xb08968);
    box(230 + 10 * state.aim, 172, 8, 8, 0xffffff);
    this.info.setText(`SCORE ${state.score}\nMISSES ${state.misses}\nPRIZES ${state.prizes}`);
  }

  update() {
    const bPressed = this.keys.b.isDown && !this.bWasDown;
    this.bWasDown = this.keys.b.isDown;
    if (state.over || state.won) {
      if (bPressed) this.newGame();
    } else if (++this.ticks % 8 === 0) {
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
