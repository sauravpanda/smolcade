const COLS = 8, ROWS = 6;
const TICKS_PER_STEP = 12, DAY = 24;
const KINDS = {
  radish: { letter: "r", cost: 2, grows: 8, price: 5, falls: 1, rises: 3, color: 0xff5d8f },
  corn: { letter: "c", cost: 4, grows: 16, price: 12, falls: 2, rises: 6, color: 0xffd60a },
  melon: { letter: "m", cost: 8, grows: 28, price: 26, falls: 4, rises: 12, color: 0x80ed99 },
};
const NAMES = Object.keys(KINDS);
const BUTTONS = [...NAMES, "can", "hand", "well"];
const PLACES = [[0, 1], [7, 4], [3, 0], [4, 5], [7, 0]];
const RENT = { 48: 20, 96: 80, 144: 200 };

const px = (col) => 30 + 20 * col;
const py = (row) => 60 + 20 * row;

class Main extends Phaser.Scene {
  create() {
    this.keyA = this.input.keyboard.addKeys({ a: "SPACE" }).a;
    this.aWasDown = false;
    this.pointerWasDown = false;
    const style = { fontSize: "10px", color: "#ffffff" };
    this.buttonViews = BUTTONS.map((name, i) => {
      const view = this.add.rectangle(35 + 34 * i, 36, 30, 16, 0x415a77);
      this.add.text(22 + 34 * i, 31, name.slice(0, 4), style);
      return view;
    });
    this.soilViews = [];
    this.plantViews = [];
    for (let n = 0; n < COLS * ROWS; n++) {
      const x = px(n % COLS), y = py(Math.floor(n / COLS));
      this.soilViews.push(this.add.rectangle(x, y, 18, 18, 0x4a3728));
      this.plantViews.push(this.add.rectangle(x, y, 8, 8, 0xffffff));
    }
    this.topText = this.add.text(20, 10, "", style);
    this.priceTexts = NAMES.map((_, i) => this.add.text(228, 60 + 16 * i, "", style));
    this.animals = [];
    this.newGame();
    this.publish();
  }

  newGame() {
    for (const animal of this.animals) animal.view.destroy();
    this.animals = [];
    this.came = 0;
    this.ticks = 0;
    this.beds = Array(COLS * ROWS).fill(null);
    Object.assign(state, {
      steps: 0, money: 20, day: 1, tool: "hand", can: 10, filling: 0, prices: NAMES.map((name) => KINDS[name].price), over: false, won: false,
    });
  }

  // Touching

  touch(x, y) {
    const button = BUTTONS.findIndex((_, i) => x >= 20 + 34 * i && x < 50 + 34 * i && y >= 28 && y < 44);
    if (button >= 0) return this.touchButton(BUTTONS[button]);
    const col = Math.floor((x - 20) / 20), row = Math.floor((y - 50) / 20);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;
    const animal = this.animals.find((a) => a.col === col && a.row === row);
    if (animal) {
      if (--animal.touches === 0) this.removeAnimal(animal);
    } else {
      this.touchBed(row * COLS + col);
    }
  }

  touchButton(name) {
    if (name !== "well") {
      state.tool = name;
    } else if (state.filling === 0) {
      state.filling = 4;
      state.can = 0;
    }
  }

  touchBed(n) {
    const bed = this.beds[n];
    const kind = KINDS[state.tool];
    if (kind) {
      if (bed || state.money < kind.cost) return;
      state.money -= kind.cost;
      this.beds[n] = { name: state.tool, grown: 0, water: 0, ripe: false, age: 0, bites: 0 };
    } else if (!bed) {
      return;
    } else if (state.tool === "can") {
      if (!this.growing(bed) || state.can === 0) return;
      bed.water = 9;
      state.can--;
    } else if (bed.name === "weed") {
      this.beds[n] = null;
    } else if (bed.ripe) {
      this.sell(bed.name);
      this.beds[n] = null;
    }
  }

  sell(name) {
    const i = NAMES.indexOf(name);
    const favourite = (state.day - 1) % 3 === i;
    state.money += state.prices[i] * (favourite ? 2 : 1);
    state.prices[i] = Math.max(1, state.prices[i] - KINDS[name].falls);
  }

  growing(bed) {
    return bed !== null && bed.name !== "weed" && !bed.ripe;
  }

  // The beds above, right, below and left
  around(n) {
    const col = n % COLS, row = Math.floor(n / COLS);
    const list = [];
    if (row > 0) list.push(n - COLS);
    if (col < COLS - 1) list.push(n + 1);
    if (row < ROWS - 1) list.push(n + COLS);
    if (col > 0) list.push(n - 1);
    return list;
  }

  addWeed(n) {
    this.beds[n] = { name: "weed", age: 0, water: 0, born: state.steps };
  }

  // The parts of a step

  step() {
    const now = ++state.steps;
    state.day = Math.ceil(now / DAY);
    if (state.filling > 0 && --state.filling === 0) state.can = 10;
    if (now === 2 * DAY + 1 || now === 4 * DAY + 1) {
      for (const bed of this.beds) if (this.growing(bed)) bed.water = 9;
    }
    this.grow();
    this.spread();
    if (now % 16 === 0) {
      const n = ((now / 16) * 29 + 5) % 48;
      if (!this.beds[n]) this.addWeed(n);
    }
    for (const animal of [...this.animals]) this.act(animal);
    if (now % 10 === 0 && this.animals.length < 4) this.addAnimal();
    if (now % DAY === 0) this.evening();
  }

  grow() {
    this.beds.forEach((bed, n) => {
      if (!bed || bed.name === "weed") return;
      if (bed.ripe) {
        bed.age++;
        if (bed.age === 30) this.addWeed(n);
      } else if (bed.water > 0) {
        const weeds = this.around(n).some((k) => this.beds[k]?.name === "weed" && this.beds[k].born < state.steps);
        bed.grown++;
        bed.water = Math.max(0, bed.water - (weeds ? 2 : 1));
        if (bed.grown === KINDS[bed.name].grows) {
          bed.ripe = true;
          bed.water = 0;
        }
      }
    });
  }

  spread() {
    this.beds.forEach((bed, n) => {
      if (bed?.name !== "weed" || bed.born === state.steps) return;
      bed.age++;
      if (bed.age % 10 !== 0) return;
      const empty = this.around(n).find((k) => this.beds[k] === null);
      if (empty !== undefined) this.addWeed(empty);
    });
  }

  addAnimal() {
    const [col, row] = PLACES[this.came % PLACES.length];
    this.came++;
    const boar = this.came % 3 === 0;
    const view = this.add.rectangle(0, 0, boar ? 12 : 8, boar ? 12 : 8, boar ? 0x9d4edd : 0xe0e1dd);
    this.animals.push({ boar, col, row, touches: boar ? 2 : 1, view });
  }

  removeAnimal(animal) {
    animal.view.destroy();
    this.animals.splice(this.animals.indexOf(animal), 1);
  }

  nearestRipe({ col, row }) {
    let best = -1, least = Infinity;
    this.beds.forEach((bed, n) => {
      if (!bed?.ripe) return;
      const far = Math.abs((n % COLS) - col) + Math.abs(Math.floor(n / COLS) - row);
      if (far < least) [best, least] = [n, far];
    });
    return best;
  }

  act(animal) {
    if (state.steps % (animal.boar ? 3 : 2) !== 0) return;
    const goal = this.nearestRipe(animal);
    if (goal < 0) return;
    const col = goal % COLS, row = Math.floor(goal / COLS);
    if (col === animal.col && row === animal.row) {
      if (animal.boar) {
        this.beds[goal] = null;
      } else if (++this.beds[goal].bites === 3) {
        this.beds[goal] = null;
        this.removeAnimal(animal);
      }
      return;
    }
    if (col !== animal.col) animal.col += Math.sign(col - animal.col);
    else animal.row += Math.sign(row - animal.row);
    const n = animal.row * COLS + animal.col;
    if (animal.boar && this.beds[n] && this.beds[n].name !== "weed") this.beds[n] = null;
  }

  evening() {
    state.prices = state.prices.map((price, i) => Math.min(KINDS[NAMES[i]].price, price + KINDS[NAMES[i]].rises));
    const rent = RENT[state.steps] ?? 0;
    if (state.money < rent) {
      state.over = true;
      return;
    }
    state.money -= rent;
    if (state.steps === 6 * DAY) state.won = true;
  }

  // Showing

  letter(bed) {
    if (!bed) return ".";
    if (bed.name === "weed") return "x";
    const { letter } = KINDS[bed.name];
    return bed.ripe ? letter.toUpperCase() : letter;
  }

  publish() {
    const rows = (one) => Array.from({ length: ROWS }, (_, r) => this.beds.slice(COLS * r, COLS * (r + 1)).map(one).join(""));
    state.beds = rows((bed) => this.letter(bed));
    state.water = rows((bed) => bed?.water ?? 0);
    state.animals = this.animals.map((a) => `${a.boar ? "b" : "m"}${a.col},${a.row}:${a.touches}`).join(" ");

    this.buttonViews.forEach((view, i) => view.setFillStyle(BUTTONS[i] === state.tool ? 0xe07a1f : 0x415a77));
    this.beds.forEach((bed, n) => {
      this.soilViews[n].setFillStyle(bed && bed.water > 0 ? 0x1d4e89 : 0x4a3728);
      const plant = this.plantViews[n].setVisible(bed !== null);
      if (!bed) return;
      if (bed.name === "weed") plant.setSize(14, 14).setFillStyle(0x386641);
      else plant.setSize(bed.ripe ? 16 : 8, bed.ripe ? 16 : 8).setFillStyle(KINDS[bed.name].color);
    });
    for (const { view, col, row } of this.animals) view.setPosition(px(col), py(row));
    this.topText.setText(`MONEY ${state.money}  DAY ${state.day}  CAN ${state.can}`);
    this.priceTexts.forEach((text, i) => text.setText(`${NAMES[i]} ${state.prices[i]}`));
  }

  update() {
    const aPressed = this.keyA.isDown && !this.aWasDown;
    this.aWasDown = this.keyA.isDown;
    const pointer = this.input.activePointer;
    const touched = pointer.isDown && !this.pointerWasDown;
    this.pointerWasDown = pointer.isDown;
    if (state.over || state.won) {
      if (aPressed) this.newGame();
    } else {
      if (touched) this.touch(pointer.x, pointer.y);
      if (++this.ticks % TICKS_PER_STEP === 0) this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
