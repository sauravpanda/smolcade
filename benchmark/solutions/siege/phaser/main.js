const TICKS_PER_STEP = 10;
const COLUMNS = 8;
const LANES = 5;
const MAX_SHOTS = 12;
const REMOVE = 4;
const DEFENDERS = [
  { letter: "p", name: "Prod", cost: 10, health: 8, rest: 10, timer: 15 },
  { letter: "s", name: "Shoot", cost: 20, health: 8, rest: 15, timer: 3 },
  { letter: "b", name: "Block", cost: 10, health: 40, rest: 30, timer: 0 },
  { letter: "m", name: "Mine", cost: 5, health: 8, rest: 25, timer: 20 },
];
const ATTACKERS = {
  w: { health: 5, speed: 4, bite: 1 },
  r: { health: 3, speed: 6, bite: 1 },
  j: { health: 4, speed: 5, bite: 1 },
  g: { health: 14, speed: 3, bite: 3 },
};
const WAVES = [
  { gap: 15, coming: "w2 w0 r3 w4 j1 w2".split(" ") },
  { gap: 10, coming: "w1 j3 g2 r0 r2 w4 j1 r3 w0 g4".split(" ") },
  { gap: 6, coming: "g1 w3 j0 r2 g4 w1 j2 r4 w0 g3 r1 w2".split(" ") },
];
const COLORS = {
  p: 0xffd166, s: 0x4cc9f0, b: 0x9c6644, m: 0x6c757d, a: 0xff4d4d,
  w: 0x80ed99, r: 0xff9f1c, j: 0xc77dff, g: 0x2a9d8f,
  piece: 0xffff66, shot: 0xffffff, guard: 0x4361ee,
};

const leftOf = (column) => 50 + 30 * column;
const middleOf = (column) => leftOf(column) + 15;
const laneY = (lane) => 50 + 28 * lane;
const columnAt = (x) => Math.floor((x - 50) / 30);

class Main extends Phaser.Scene {
  create() {
    this.aKey = this.input.keyboard.addKey("SPACE");
    this.pointerWasDown = false;
    this.views = [];
    this.buttons = [...DEFENDERS.map((d) => d.name + "\n" + d.cost), "Remove"].map((label, i) => {
      const box = this.add.rectangle(26 + 40 * i, 14, 36, 20, 0x33415c);
      this.add.text(26 + 40 * i, 14, label, { fontSize: "9px", color: "#ffffff", align: "center" }).setOrigin(0.5);
      return box;
    });
    this.info = this.add.text(212, 8, "", { fontSize: "11px", color: "#ffffff" });
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    this.squares = Array(COLUMNS * LANES).fill(null);
    this.pieces = Array(COLUMNS * LANES).fill(0);
    this.shots = [];
    this.attackers = [];
    this.fallSquare = 34;
    this.came = 0;
    Object.assign(state, {
      steps: 0, wave: 1, next: 24, energy: 20, chosen: 0, rests: [0, 0, 0, 0], guards: [1, 1, 1, 1, 1],
      destroyed: 0, over: false, won: false,
    });
  }

  update() {
    const pressed = Phaser.Input.Keyboard.JustDown(this.aKey);
    const pointer = this.input.activePointer;
    const touched = pointer.isDown && !this.pointerWasDown;
    this.pointerWasDown = pointer.isDown;

    if (state.over || state.won) {
      if (pressed) this.newGame();
    } else {
      if (touched) this.touch(Math.round(pointer.x), Math.round(pointer.y));
      if (++this.ticks % TICKS_PER_STEP === 0) this.step();
    }
    this.publish();
  }

  touch(x, y) {
    if (y >= 4 && y < 24) {
      const button = Math.floor((x - 8) / 40);
      if (button >= 0 && button < 5 && x - 8 - 40 * button < 36) state.chosen = button;
      return;
    }
    const column = columnAt(x), lane = Math.floor((y - 36) / 28);
    if (column < 0 || column >= COLUMNS || lane < 0 || lane >= LANES) return;
    const square = lane * COLUMNS + column;
    if (this.pieces[square] > 0) {
      this.pieces[square] = 0;
      state.energy += 5;
    } else if (state.chosen === REMOVE) {
      this.squares[square] = null;
    } else if (!this.squares[square]) {
      const kind = DEFENDERS[state.chosen];
      if (state.rests[state.chosen] > 0 || state.energy < kind.cost) return;
      state.energy -= kind.cost;
      state.rests[state.chosen] = kind.rest;
      this.squares[square] = { letter: kind.letter, health: kind.health, timer: kind.timer };
    }
  }

  step() {
    state.steps++;
    this.runTimers();
    this.shots = this.shots.filter((shot) => this.fly(shot));
    this.gotThrough = false;
    for (const attacker of [...this.attackers]) {
      if (attacker.health > 0) this.act(attacker);
    }
    this.eachDefender("s", (shooter, column, lane) => this.shoot(shooter, column, lane));
    this.eachDefender("p", (producer, column, lane) => this.produce(producer, lane * COLUMNS + column));
    if (state.steps % 15 === 0) {
      this.addPiece(this.fallSquare);
      this.fallSquare = (this.fallSquare * 21 + 7) % 40;
    }
    this.comeAndEnd();
  }

  runTimers() {
    state.rests = state.rests.map((rest) => Math.max(0, rest - 1));
    this.pieces = this.pieces.map((timer) => Math.max(0, timer - 1));
    this.eachDefender("m", (mine) => {
      mine.timer--;
      if (mine.timer === 0) mine.letter = "a";
    });
  }

  eachDefender(letter, action) {
    this.squares.forEach((defender, i) => {
      if (defender && defender.letter === letter) action(defender, i % COLUMNS, Math.floor(i / COLUMNS));
    });
  }

  // Moves a shot. False when it is gone.
  fly(shot) {
    const from = shot.x;
    shot.x += 12;
    let target = null;
    for (const attacker of this.attackers) {
      if (attacker.lane !== shot.lane || attacker.x < from || attacker.x > shot.x + 6) continue;
      if (!target || attacker.x < target.x) target = attacker;
    }
    if (!target) return shot.x <= 300;
    target.health--;
    if (target.health === 0) this.destroy([target]);
    return false;
  }

  destroy(targets) {
    for (const target of targets) target.health = 0;
    state.destroyed += targets.length;
    this.attackers = this.attackers.filter((attacker) => !targets.includes(attacker));
  }

  act(attacker) {
    const { bite, speed } = ATTACKERS[attacker.letter];
    const lane = attacker.lane;
    const column = columnAt(attacker.x);
    const square = lane * COLUMNS + column;
    const defender = column >= 0 && column < COLUMNS ? this.squares[square] : null;
    if (!defender) {
      attacker.x -= speed;
      if (attacker.x >= 40) return;
      if (state.guards[lane] === 1) {
        state.guards[lane] = 0;
        this.destroy(this.attackers.filter((other) => other.lane === lane));
      } else {
        this.gotThrough = true;
      }
    } else if (defender.letter === "a") {
      this.destroy(this.attackers.filter((other) => other.lane === lane && Math.abs(other.x - middleOf(column)) <= 30));
      this.squares[square] = null;
    } else if (attacker.letter === "j") {
      attacker.x = leftOf(column) - 1;
      attacker.letter = "w";
    } else {
      defender.health -= bite;
      if (defender.health <= 0) this.squares[square] = null;
    }
  }

  shoot(shooter, column, lane) {
    if (shooter.timer > 0) shooter.timer--;
    if (shooter.timer > 0 || this.shots.length >= MAX_SHOTS) return;
    if (!this.attackers.some((attacker) => attacker.lane === lane && attacker.x >= middleOf(column))) return;
    this.shots.push({ x: middleOf(column), lane });
    shooter.timer = 6;
  }

  produce(producer, square) {
    if (this.pieces[square] > 0) return;
    producer.timer--;
    if (producer.timer > 0) return;
    this.addPiece(square);
    producer.timer = 20;
  }

  addPiece(square) {
    if (this.pieces[square] === 0) this.pieces[square] = 40;
  }

  comeAndEnd() {
    const { gap, coming } = WAVES[state.wave - 1];
    if (this.came < coming.length) {
      state.next--;
      if (state.next === 0) {
        const [letter, lane] = coming[this.came++];
        this.attackers.push({ letter, lane: Number(lane), x: 300, health: ATTACKERS[letter].health });
        if (this.came < coming.length) state.next = gap;
      }
    }
    if (this.gotThrough) {
      state.over = true;
    } else if (this.came === coming.length && this.attackers.length === 0) {
      if (state.wave === WAVES.length) {
        state.won = true;
      } else {
        state.wave++;
        state.next = 20;
        this.came = 0;
      }
    }
  }

  publish() {
    const defenders = [], pieces = [];
    for (const view of this.views) view.destroy();
    this.views = [];
    const draw = (x, y, w, h, color) => this.views.push(this.add.rectangle(x, y, w, h, color));

    state.guards.forEach((guard, lane) => {
      if (guard === 1) draw(30, laneY(lane), 10, 16, COLORS.guard);
    });
    for (let square = 0; square < COLUMNS * LANES; square++) {
      const column = square % COLUMNS, lane = Math.floor(square / COLUMNS);
      const defender = this.squares[square];
      if (defender) {
        defenders.push([defender.letter, column, lane, defender.health].join());
        draw(middleOf(column), laneY(lane), 14, 14, COLORS[defender.letter]);
      }
      if (this.pieces[square] > 0) {
        pieces.push([column, lane, this.pieces[square]].join());
        draw(leftOf(column) + 4, laneY(lane) - 9, 6, 6, COLORS.piece);
      }
    }
    for (const { letter, x, lane } of this.attackers) draw(x, laneY(lane), 10, 16, COLORS[letter]);
    for (const { x, lane } of this.shots) draw(x, laneY(lane), 6, 6, COLORS.shot);

    state.defenders = defenders.join(" ");
    state.pieces = pieces.join(" ");
    state.shots = this.shots.map((s) => [s.x, s.lane].join()).join(" ");
    state.attackers = this.attackers.map((a) => [a.letter, a.x, a.lane, a.health].join()).join(" ");
    this.buttons.forEach((box, i) => box.setFillStyle(i === state.chosen ? 0xd62828 : 0x33415c));
    this.info.setText("Energy " + state.energy + "\nWave " + state.wave);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
