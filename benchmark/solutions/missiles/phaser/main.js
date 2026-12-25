const TARGETS = [
  { x: 20, base: 0 }, { x: 50, city: 0 }, { x: 80, city: 1 }, { x: 110, city: 2 }, { x: 160, base: 1 },
  { x: 210, city: 3 }, { x: 240, city: 4 }, { x: 270, city: 5 }, { x: 300, base: 2 },
];
const BASE_X = [20, 160, 300];
const GROUND = 160;
const SIZES = [4, 8, 12, 16, 12, 8, 4];
const WAVES = [
  { rockets: 8, every: 4, speed: 4, planes: [] },
  { rockets: 12, every: 4, speed: 5, planes: [20] },
  { rockets: 16, every: 3, speed: 8, planes: [12, 32] },
];
const PLAIN = 1, SPLITTER = 2, ARMOURED = 3, CRACKED = 4;
const POINTS = { [PLAIN]: 10, [SPLITTER]: 20, [CRACKED]: 30 };
const ROCKET_COLORS = { [PLAIN]: 0xff4d6d, [SPLITTER]: 0xffd60a, [ARMOURED]: 0xadb5bd, [CRACKED]: 0xf77f00 };

const text = (list, extra) => list.map((o) => [o.x, o.y, ...(extra ? [extra(o)] : [])].join(",")).join(" ");

class Main extends Phaser.Scene {
  create() {
    this.aKey = this.input.keyboard.addKey("SPACE");
    this.aWasDown = false;
    this.touches = [];
    this.input.on("pointerdown", (pointer) => this.touches.push({ x: Math.round(pointer.x), y: Math.round(pointer.y) }));
    this.pen = this.add.graphics();
    this.label = this.add.text(4, 171, "", { fontSize: "9px", color: "#ffffff" });
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    this.number = 1;
    this.cities = Array(6).fill(true);
    this.shots = [];
    this.blasts = [];
    this.rockets = [];
    this.planes = [];
    this.boxes = [];
    Object.assign(state, { steps: 0, score: 0, wave: 1, clock: 0, frozen: 0, spare: 0, ammo: [8, 8, 8], over: false, won: false });
    this.rocketsCome = 0;
  }

  nextNumber() {
    this.number = (this.number * 13 + 7) % 64;
    return this.number;
  }

  addPoints(points) {
    const before = Math.floor(state.score / 500);
    state.score += points;
    state.spare += Math.floor(state.score / 500) - before;
  }

  /** The nearest of some bases, the left one if two are equally near. */
  nearestBase(x, bases) {
    return bases.reduce((best, b) => (Math.abs(BASE_X[b] - x) < Math.abs(BASE_X[best] - x) ? b : best));
  }

  touch({ x, y }) {
    const loaded = [0, 1, 2].filter((b) => state.ammo[b] > 0);
    if (y >= 150 || loaded.length === 0) return;
    const base = this.nearestBase(x, loaded);
    state.ammo[base]--;
    const distance = Math.max(Math.abs(x - BASE_X[base]), GROUND - y);
    this.shots.push(this.flight({ x: BASE_X[base], y: GROUND }, { x, y }, Math.ceil(distance / 24)));
  }

  flight(start, goal, moves) {
    return { x: start.x, y: start.y, start: { x: start.x, y: start.y }, goal, moves, made: 0 };
  }

  /** One move. Returns true if the goal is reached. */
  move(o) {
    o.made++;
    o.x = o.start.x + Math.floor(((o.goal.x - o.start.x) * o.made) / o.moves);
    o.y = o.start.y + Math.floor(((o.goal.y - o.start.y) * o.made) / o.moves);
    return o.made === o.moves;
  }

  addRocket(kind, start, target) {
    const moves = (GROUND - start.y) / WAVES[state.wave - 1].speed;
    this.rockets.push({ ...this.flight(start, { x: TARGETS[target - 1].x, y: GROUND }, moves), kind, target, crackedBy: null });
  }

  addBlast({ x, y }, level) {
    this.blasts.push({ x, y, level, age: 0 });
  }

  step() {
    state.steps++;
    this.blasts.forEach((b) => b.age++);
    this.blasts = this.blasts.filter((b) => b.age < SIZES.length);
    this.shots = this.shots.filter((shot) => {
      if (!this.move(shot)) return true;
      this.addBlast(shot, 1);
      return false;
    });
    if (state.frozen > 0) {
      state.frozen--;
    } else {
      state.clock++;
      this.moveRockets();
      this.movePlanes();
      this.bringNew();
    }
    this.moveBoxes();
    this.catchThings();
    this.endStep();
  }

  moveRockets() {
    const parts = [];
    this.rockets = this.rockets.filter((rocket) => {
      if (this.move(rocket)) {
        this.addBlast(rocket, 1);
        const { city, base } = TARGETS[rocket.target - 1];
        if (city !== undefined) this.cities[city] = false;
        else state.ammo[base] = 0;
        return false;
      }
      if (rocket.kind !== SPLITTER || rocket.y !== 80) return true;
      parts.push(rocket);
      return false;
    });
    for (const old of parts) {
      for (const target of [old.target - 1, old.target, old.target + 1]) {
        if (target >= 1 && target <= 9) this.addRocket(PLAIN, old, target);
      }
    }
  }

  movePlanes() {
    this.planes.forEach((plane) => { plane.x += 8; });
    this.planes = this.planes.filter((plane) => plane.x < 320);
    for (const plane of this.planes) {
      if (plane.x % 64 === 0) this.addRocket(PLAIN, plane, 1 + (this.nextNumber() % 9));
    }
  }

  bringNew() {
    const wave = WAVES[state.wave - 1];
    if (wave.planes.includes(state.clock)) this.planes.push({ x: 0, y: 40 });
    if (state.clock % wave.every !== 0 || this.rocketsCome === wave.rockets) return;
    const n = ++this.rocketsCome;
    const x = this.nextNumber() * 5;
    const target = 1 + (this.nextNumber() % 9);
    this.addRocket(n % 5 === 0 ? ARMOURED : n % 4 === 0 ? SPLITTER : PLAIN, { x, y: 0 }, target);
  }

  moveBoxes() {
    this.boxes.forEach((box) => { box.y += 4; });
    for (const box of this.boxes) if (box.y >= GROUND) state.ammo[this.nearestBase(box.x, [0, 1, 2])] += 3;
    this.boxes = this.boxes.filter((box) => box.y < GROUND);
  }

  catchThings() {
    // Blasts that are added on the way are visited by this loop as well.
    for (const blast of this.blasts) {
      const size = SIZES[blast.age];
      const reached = (o) => Math.abs(o.x - blast.x) <= size && Math.abs(o.y - blast.y) <= size;

      this.rockets = this.rockets.filter((rocket) => {
        if (!reached(rocket) || rocket.crackedBy === blast) return true;
        if (rocket.kind === ARMOURED) {
          rocket.kind = CRACKED;
          rocket.crackedBy = blast;
          return true;
        }
        this.addPoints(POINTS[rocket.kind] * blast.level);
        this.addBlast(rocket, blast.level + 1);
        return false;
      });
      this.planes = this.planes.filter((plane) => {
        if (!reached(plane)) return true;
        this.addPoints(50 * blast.level);
        this.boxes.push({ x: plane.x, y: plane.y });
        return false;
      });
      this.boxes = this.boxes.filter((box) => {
        if (box.y < 80 || !reached(box)) return true;
        state.frozen = 8;
        return false;
      });
    }
  }

  endStep() {
    if (!this.cities.includes(true)) {
      state.over = true;
      return;
    }
    const left = [this.rockets, this.planes, this.boxes, this.shots, this.blasts].some((list) => list.length > 0);
    if (left || this.rocketsCome < WAVES[state.wave - 1].rockets) return;
    const ammo = state.ammo.reduce((sum, n) => sum + n, 0);
    this.addPoints(5 * ammo + 20 * this.cities.filter((stands) => stands).length);
    if (state.wave === 3) {
      state.won = true;
      return;
    }
    while (state.spare > 0 && this.cities.includes(false)) {
      this.cities[this.cities.indexOf(false)] = true;
      state.spare--;
    }
    state.wave++;
    state.clock = 0;
    state.frozen = 0;
    state.ammo = [8, 8, 8];
    this.rocketsCome = 0;
  }

  publish() {
    state.cities = this.cities.map((stands) => (stands ? "x" : ".")).join("");
    state.shots = text(this.shots);
    state.planes = text(this.planes);
    state.boxes = text(this.boxes);
    state.rockets = text(this.rockets, (r) => r.kind);
    state.blasts = text(this.blasts, (b) => SIZES[b.age]);

    this.pen.clear();
    const draw = ({ x, y }, color, w, h = w) => this.pen.fillStyle(color).fillRect(x - w / 2, y - h / 2, w, h);
    for (const { x, city } of TARGETS) {
      if (city === undefined) draw({ x, y: GROUND + 5 }, 0x4895ef, 20, 10);
      else if (this.cities[city]) draw({ x, y: GROUND + 5 }, 0x80ed99, 20, 10);
    }
    this.blasts.forEach((b) => draw(b, 0xffffff, 2 * SIZES[b.age]));
    this.planes.forEach((p) => draw(p, 0xc77dff, 12, 8));
    this.boxes.forEach((b) => draw(b, 0xbc6c25, 10));
    this.rockets.forEach((r) => draw(r, ROCKET_COLORS[r.kind], 6, 8));
    this.shots.forEach((s) => draw(s, 0x00f5d4, 6));
    this.label.setText(`AMMO ${state.ammo.join(" ")}   WAVE ${state.wave}   SCORE ${state.score}`);
  }

  update() {
    const aPressed = this.aKey.isDown && !this.aWasDown;
    this.aWasDown = this.aKey.isDown;
    const touches = this.touches.splice(0);
    if (state.over || state.won) {
      if (!aPressed) return;
      this.newGame();
    } else {
      touches.forEach((place) => this.touch(place));
      if (++this.ticks % 10 === 0) this.step();
      else if (touches.length === 0) return;
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
