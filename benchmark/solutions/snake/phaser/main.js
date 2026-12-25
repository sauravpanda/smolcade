const VEC = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE = { up: "down", down: "up", left: "right", right: "left" };
const WALLS = ["6,1", "6,2", "5,6", "9,5"];
const PORTAL = { "9,1": [2, 6], "2,6": [9, 1] };
const PLACES = [[7, 4], [7, 0], [1, 1], [10, 6], [4, 3], [11, 2], [3, 7], [8, 3]];

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE" });
    const square = (col, row, color) => this.add.rectangle(50 + col * 20, 28 + row * 20, 18, 18, color);
    for (const key of Object.keys(PORTAL)) square(...key.split(",").map(Number), 0xb065f0);
    for (const key of WALLS) square(...key.split(",").map(Number), 0x9aa5b1);
    this.foodBox = square(0, 0, 0xff4d5e);
    this.bodyBoxes = Array.from({ length: 13 }, () => square(0, 0, 0x3fbf5f).setVisible(false));
    this.headBox = square(0, 0, 0xffe14d);
    this.scoreText = this.add.text(42, 2, "0", { fontSize: "12px", color: "#ffffff" });
    this.start();
    this.show();
  }

  start() {
    Object.assign(state, {
      steps: 0, score: 0, snake: [[3, 4], [2, 4], [1, 4]], food: PLACES[0].slice(), over: false, won: false,
    });
    this.heading = "right";
    this.presses = [];
    this.clock = 0;
    this.toGrow = 0;
    this.meals = 0;
    this.place = 1; // the place to try next
  }

  covered([col, row]) {
    return state.snake.some(([c, r]) => c === col && r === row);
  }

  press(name) {
    if (this.presses.length === 2) return;
    const last = this.presses.length ? this.presses[this.presses.length - 1] : this.heading;
    if (name !== last && name !== OPPOSITE[last]) this.presses.push(name);
  }

  step() {
    state.steps++;
    if (this.presses.length) this.heading = this.presses.shift();
    const [dx, dy] = VEC[this.heading];
    const [hx, hy] = state.snake[0];
    let next = [(hx + dx + 12) % 12, (hy + dy + 8) % 8];
    next = (PORTAL[String(next)] || next).slice();

    const eats = String(next) === String(state.food);
    let points = 0;
    if (eats) {
      this.meals++;
      points = this.meals % 4 === 0 ? 3 : 1;
      this.toGrow += this.meals % 4 === 0 ? 2 : 1;
    }
    const rest = this.toGrow > 0 ? state.snake : state.snake.slice(0, -1);
    if (WALLS.includes(String(next)) || rest.some((s) => String(s) === String(next))) {
      state.over = true;
      return;
    }
    if (this.toGrow > 0) this.toGrow--;
    state.snake = [next, ...rest];
    if (!eats) return;
    state.score += points;
    for (let tries = 0; tries < PLACES.length; tries++) {
      const place = PLACES[this.place];
      this.place = (this.place + 1) % PLACES.length;
      if (!this.covered(place)) {
        state.food = place.slice();
        break;
      }
    }
    state.won = state.snake.length >= 12;
  }

  show() {
    const put = (box, [col, row]) => box.setPosition(50 + col * 20, 28 + row * 20).setVisible(true);
    put(this.foodBox, state.food);
    put(this.headBox, state.snake[0]);
    this.bodyBoxes.forEach((box, i) => {
      if (i + 1 < state.snake.length) put(box, state.snake[i + 1]);
      else box.setVisible(false);
    });
    this.scoreText.setText(String(state.score));
  }

  update() {
    // Read every key on every tick, so that no old press is left over.
    const pressed = {};
    for (const name in this.keys) pressed[name] = Phaser.Input.Keyboard.JustDown(this.keys[name]);
    if (state.over || state.won) {
      if (pressed.a) this.start();
    } else {
      this.clock++;
      for (const name in VEC) if (pressed[name]) this.press(name);
      if (this.clock % 15 === 0) this.step();
    }
    this.show();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
