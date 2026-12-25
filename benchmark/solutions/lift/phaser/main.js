const TICKS_PER_STEP = 15;
const PASSENGERS = [
  [2, 3, 1], [4, 1, 4], [10, 5, 2], [12, 2, 5], [12, 2, 3], [13, 2, 1],
  [20, 4, 1], [24, 1, 5], [30, 3, 5], [31, 3, 2], [40, 5, 1], [44, 1, 2],
].map(([came, from, to]) => ({ came, from, to }));
const floorY = (floor) => 192 - 32 * floor;

class Main extends Phaser.Scene {
  create() {
    this.keyA = this.input.keyboard.addKey("SPACE");
    this.wasDown = false;
    const style = { fontSize: "14px", color: "#ffffff" };
    this.buttons = [];
    this.counts = [];
    for (let floor = 1; floor <= 5; floor++) {
      this.buttons.push(this.add.rectangle(40, floorY(floor), 40, 24, 0x5b7083));
      this.counts.push(this.add.text(145, floorY(floor), "0", style).setOrigin(0.5));
    }
    this.lift = this.add.rectangle(95, floorY(1), 30, 24, 0x4cc9f0);
    this.scoreText = this.add.text(220, 6, "Score 0", style);
    this.newGame();
    this.show();
  }

  newGame() {
    this.ticks = 0;
    this.queues = [[], [], [], [], []];
    this.cabin = [];
    this.delivered = 0;
    Object.assign(state, {
      steps: 0, score: 0, lost: 0, floor: 1, direction: 0, doors: 0,
      requests: [false, false, false, false, false],
      over: false, won: false,
    });
  }

  update() {
    // Read both every tick, so that presses during the wrong phase are used up.
    const pressedA = Phaser.Input.Keyboard.JustDown(this.keyA);
    const pointer = this.input.activePointer;
    const touched = pointer.isDown && !this.wasDown;
    this.wasDown = pointer.isDown;

    if (state.over || state.won) {
      if (pressedA) this.newGame();
    } else {
      if (touched) this.touch(pointer.x, pointer.y);
      if (++this.ticks % TICKS_PER_STEP === 0) this.step();
    }
    this.show();
  }

  touch(x, y) {
    for (let floor = 1; floor <= 5; floor++) {
      const dx = x - 40, dy = y - floorY(floor);
      if (dx < -20 || dx >= 20 || dy < -12 || dy >= 12) continue;
      if (state.doors > 0 && state.floor === floor) state.doors = 3;
      else state.requests[floor - 1] = !state.requests[floor - 1];
    }
  }

  step() {
    const now = ++state.steps;
    for (const p of PASSENGERS) if (p.came === now) this.queues[p.from - 1].push(p);

    this.operate();
    if (state.doors > 0) this.exchange(now);

    this.queues = this.queues.map((queue) => {
      const patient = queue.filter((p) => now < p.came + 25);
      state.lost += queue.length - patient.length;
      return patient;
    });

    if (state.lost >= 3) state.over = true;
    else if (this.delivered + state.lost === PASSENGERS.length) state.won = true;
  }

  operate() {
    const here = state.floor;
    if (state.doors > 0) {
      state.doors--;
    } else if (state.requests[here - 1]) {
      state.doors = 3;
      state.requests[here - 1] = false;
    } else {
      const wanted = [1, 2, 3, 4, 5].filter((f) => state.requests[f - 1]);
      if (wanted.length === 0) {
        state.direction = 0;
        return;
      }
      if (state.direction === 0) {
        // Nearest first; of two equally near, the higher.
        wanted.sort((p, q) => Math.abs(p - here) - Math.abs(q - here) || q - p);
        state.direction = Math.sign(wanted[0] - here);
      } else if (!wanted.some((f) => Math.sign(f - here) === state.direction)) {
        state.direction = -state.direction;
      }
      state.floor += state.direction;
    }
  }

  exchange(now) {
    const leaving = this.cabin.filter((p) => p.to === state.floor);
    this.cabin = this.cabin.filter((p) => p.to !== state.floor);
    for (const p of leaving) state.score += now - p.came <= 12 ? 5 : 3;
    this.delivered += leaving.length;
    const queue = this.queues[state.floor - 1];
    while (queue.length > 0 && this.cabin.length < 3) {
      const p = queue.shift();
      this.cabin.push(p);
      state.requests[p.to - 1] = true;
    }
  }

  show() {
    const digits = (list) => list.map((p) => p.to).join("");
    state.waiting = this.queues.map(digits);
    state.riders = digits(this.cabin);
    this.buttons.forEach((b, i) => b.setFillStyle(state.requests[i] ? 0xffd23f : 0x5b7083));
    this.counts.forEach((t, i) => t.setText(String(this.queues[i].length)));
    this.lift.y = floorY(state.floor);
    this.lift.setFillStyle(state.doors > 0 ? 0x80ed99 : 0x4cc9f0);
    this.scoreText.setText("Score " + state.score);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
