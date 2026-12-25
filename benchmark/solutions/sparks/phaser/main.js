const TICKS_PER_STEP = 10;
const TOP = 20;
const LEVELS = [
  { kinds: "pbpsphpdpbpspphpspbd", start: 14, goal: 10, touches: 3 },
  { kinds: "psdpbhpsdpbphspdphbpspdp", start: 17, goal: 15, touches: 3 },
  { kinds: "hpsbdphspdbphsdpbshpdpsbhpdp", start: 20, goal: 21, touches: 4 },
];
const DOT_SPEEDS = [[3, 2], [-2, 3], [4, -1], [-3, -2], [2, -4]];
const SPARK_SPEEDS = [[-5, -8], [0, -11], [5, -8]];
const REACHES = {
  touch: [9, 18, 27, 27, 18, 9],
  small: [7, 14, 21, 21, 14, 7],
  big: [12, 24, 36, 36, 24, 12],
};
const COLORS = { p: 0x4cc9f0, b: 0xff9f1c, s: 0xffff66, d: 0xc77dff, l: 0xffffff, h: 0x8d99ae, c: 0x80ed99 };
const BURST_COLOR = 0xb5344a;
const SPARK_COLOR = 0xff66cc;

class Main extends Phaser.Scene {
  create() {
    this.aKey = this.input.keyboard.addKey("SPACE");
    this.pointerWasDown = false;
    this.dots = [];
    this.bursts = [];
    this.sparks = [];
    this.info = this.add.text(4, 3, "", { fontSize: "12px", color: "#ffffff" }).setDepth(10);
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    Object.assign(state, { steps: 0, score: 0, chain: 0, over: false, won: false });
    this.startLevel(1);
  }

  startLevel(level) {
    for (const thing of [...this.dots, ...this.bursts, ...this.sparks]) thing.view.destroy();
    this.dots = [];
    this.bursts = [];
    this.sparks = [];
    this.rules = LEVELS[level - 1];
    this.levelSteps = 0;
    this.extraGiven = false;
    Object.assign(state, { level, touches: this.rules.touches, count: 0, clock: 40 });
    for (let i = 1; i <= this.rules.start; i++) this.addDot(i, false);
  }

  addDot(i, late) {
    const kind = this.rules.kinds[i - 1];
    const x = late ? 4 : 20 + ((i * 67 + state.level * 31) % 280);
    const y = 30 + ((i * 43 + state.level * 17) % 140);
    const [vx, vy] = DOT_SPEEDS[i % 5];
    const view = this.add.rectangle(x, y, 8, 8, COLORS[kind]).setDepth(2);
    this.dots.push({ kind, x, y, vx, vy, timer: 0, number: 0, view });
  }

  addBurst(x, y, reaches, number) {
    const view = this.add.rectangle(x, y, 2 * reaches[0], 2 * reaches[0], BURST_COLOR).setDepth(1);
    this.bursts.push({ x, y, reaches, stage: 0, number, view });
  }

  addSpark(x, y, vx, vy, number) {
    const view = this.add.rectangle(x, y, 6, 6, SPARK_COLOR).setDepth(3);
    this.sparks.push({ x, y, vx, vy, number, view });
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
    if (y < TOP || state.touches === 0) return;
    state.touches--;
    this.addBurst(x, y, REACHES.touch, 0);
  }

  // Keeps the things for which `stays` is true, and removes the others
  keep(name, stays) {
    this[name] = this[name].filter((thing) => {
      if (stays(thing)) return true;
      thing.view.destroy();
      return false;
    });
  }

  step() {
    state.steps++;
    this.levelSteps++;
    this.moveDots();
    this.moveSparks();

    for (const burst of this.bursts) burst.stage++;
    this.keep("bursts", (burst) => burst.stage < burst.reaches.length);

    for (const dot of [...this.dots]) {
      if (dot.timer === 0) continue;
      dot.timer--;
      if (dot.timer === 0 && dot.kind === "l") this.setOff(dot, dot.number);
    }

    this.hitDots();

    const late = this.levelSteps / 8;
    const next = this.rules.start + late;
    if (Number.isInteger(late) && next <= this.rules.kinds.length) this.addDot(next, true);

    this.finishStep();
  }

  moveDots() {
    for (const dot of this.dots) {
      if (dot.kind === "l") continue;
      dot.x += dot.vx;
      dot.y += dot.vy;
      const x = Phaser.Math.Clamp(dot.x, 4, 316);
      const y = Phaser.Math.Clamp(dot.y, 24, 176);
      if (x !== dot.x) dot.vx = -dot.vx;
      if (y !== dot.y) dot.vy = -dot.vy;
      dot.x = x;
      dot.y = y;
    }
  }

  moveSparks() {
    for (const spark of this.sparks) {
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.vy += 2;
    }
    this.keep("sparks", ({ x, y }) => x >= 0 && x <= 320 && y >= TOP && y <= 180);
  }

  hitDots() {
    // What appears from here on hits nothing before the next step.
    const bursts = [...this.bursts];
    let sparks = [...this.sparks];
    const near = (thing, dot, distance) => Math.abs(thing.x - dot.x) < distance && Math.abs(thing.y - dot.y) < distance;
    for (const dot of [...this.dots]) {
      if (dot.timer > 0) continue;
      let hitter = bursts.find((burst) => near(burst, dot, burst.reaches[burst.stage] + 4));
      if (!hitter) {
        hitter = sparks.find((spark) => near(spark, dot, 7));
        if (!hitter) continue;
        sparks = sparks.filter((spark) => spark !== hitter);
        this.keep("sparks", (spark) => spark !== hitter);
      }
      this.hit(dot, hitter.number + 1);
    }
  }

  hit(dot, number) {
    if (dot.kind === "d") {
      dot.kind = "l";
      dot.timer = 7;
      dot.number = number;
    } else if (dot.kind === "h") {
      dot.kind = "c";
      dot.timer = 8;
      dot.vx = -dot.vx;
      dot.vy = -dot.vy;
    } else {
      this.setOff(dot, number);
    }
  }

  setOff(dot, number) {
    this.keep("dots", (other) => other !== dot);
    state.count++;
    state.score += 10 * number;
    state.chain = Math.max(state.chain, number);
    if (number >= 5 && !this.extraGiven) {
      this.extraGiven = true;
      state.touches++;
    }
    if (dot.kind === "s") {
      for (const [vx, vy] of SPARK_SPEEDS) this.addSpark(dot.x, dot.y, vx, vy, number);
    } else {
      this.addBurst(dot.x, dot.y, dot.kind === "b" ? REACHES.big : REACHES.small, number);
    }
  }

  finishStep() {
    if (this.bursts.length > 0 || this.sparks.length > 0 || this.dots.some((dot) => dot.kind === "l")) return;
    if (state.count >= this.rules.goal) {
      state.score += 50 * state.touches;
      if (state.level === LEVELS.length) state.won = true;
      else this.startLevel(state.level + 1);
    } else if (state.touches === 0) {
      state.over = true;
    } else {
      state.clock--;
      if (state.clock === 0) state.over = true;
    }
  }

  publish() {
    state.dots = this.dots.map((d) => [d.kind, d.x, d.y, d.timer].join()).join(" ");
    state.bursts = this.bursts.map((b) => [b.x, b.y, b.reaches[b.stage]].join()).join(" ");
    state.sparks = this.sparks.map((s) => [s.x, s.y].join()).join(" ");
    for (const dot of this.dots) dot.view.setPosition(dot.x, dot.y).setFillStyle(COLORS[dot.kind]);
    for (const spark of this.sparks) spark.view.setPosition(spark.x, spark.y);
    for (const burst of this.bursts) burst.view.setSize(2 * burst.reaches[burst.stage], 2 * burst.reaches[burst.stage]);
    this.info.setText(`SCORE ${state.score}  TOUCHES ${state.touches}  DOTS ${state.count}/${this.rules.goal}`);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
