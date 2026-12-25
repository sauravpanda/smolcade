const COLS = 16, ROWS = 12;
const TICKS_PER_STEP = 8;
const FIRST_SQUARE = [7, 10];
const KINDS = {
  D: { health: 1, points: 10, size: 10, color: 0xffd166 },
  W: { health: 2, points: 20, size: 12, color: 0x80ed99 },
  G: { health: 4, points: 40, size: 14, color: 0xf72585 },
  X: { health: 36, points: 200, color: 0x9d4edd },
};
const SQUADS = [
  { first: 3, kind: "D", columns: [5, 5, 5, 5], leaves: "W" },
  { first: 16, kind: "D", columns: [11, 10, 9, 8], leaves: "S" },
  { first: 26, kind: "W", columns: [0, 0, 0], leaves: "W" },
  { first: 44, kind: "G", columns: [4, 11], leaves: "B" },
  { first: 58, kind: "D", columns: [2, 5, 8, 11, 14], leaves: "S" },
  { first: 66, kind: "W", columns: [15, 15, 15, 15], leaves: "W" },
  { first: 88, kind: "G", columns: [3, 8, 13], leaves: "B" },
  { first: 100, kind: "D", columns: [1, 14, 1, 14, 1, 14], leaves: "S" },
  { first: 112, kind: "W", columns: [0, 15, 0, 15], leaves: "B" },
];
const LAST_COMING = Math.max(...SQUADS.map((s) => s.first + 2 * (s.columns.length - 1)));
const DROP_COLORS = { W: 0xff7b00, S: 0x4361ee, B: 0xe63946 };

const px = (col) => 8 + 14 * col + 7;
const py = (row) => 6 + 14 * row + 7;
const inField = (col, row) => col >= 0 && col < COLS && row >= 0 && row < ROWS;

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.shipView = this.add.rectangle(0, 0, 12, 12, 0xffffff);
    this.things = []; // everything that comes and goes
    const style = { fontSize: "12px", color: "#ffffff" };
    this.texts = [20, 40, 60].map((y) => this.add.text(240, y, "", style));
    this.aWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    for (const thing of this.things) thing.view.destroy();
    this.things = [];
    this.enemies = [];
    this.shots = [];
    this.bullets = [];
    this.drops = [];
    this.helpers = [];
    this.ticks = 0;
    this.fired = false;
    this.bHeld = false;
    this.extraLife = false;
    this.bossCame = false;
    this.bossDestroyed = false;
    this.squadsLeft = SQUADS.map((s) => s.columns.length);
    Object.assign(state, {
      steps: 0, score: 0, lives: 3, power: 1, bombs: 2, ship: [...FIRST_SQUARE], shield: false, safe: 0, guard: 0, over: false, won: false,
    });
  }

  // Things that come and go

  addThing(list, thing, width, height, color) {
    thing.view = this.add.rectangle(0, 0, width, height, color);
    this.things.push(thing);
    list.push(thing);
  }

  remove(list, thing) {
    thing.view.destroy();
    this.things.splice(this.things.indexOf(thing), 1);
    list.splice(list.indexOf(thing), 1);
  }

  addEnemy(kind, col, squad = null) {
    const { health, size, color } = KINDS[kind];
    const boss = kind === "X";
    const enemy = { kind, col, row: 0, health, squad, age: 0, dir: boss || col <= 7 ? 1 : -1, width: boss ? 3 : 1, height: boss ? 2 : 1 };
    this.addThing(this.enemies, enemy, size ?? 42, size ?? 28, color);
  }

  addBullet(col, row, dir) {
    if (inField(col, row)) this.addThing(this.bullets, { col, row, dir, born: state.steps }, 6, 6, 0xff8fa3);
  }

  clearBullets() {
    for (const bullet of [...this.bullets]) this.remove(this.bullets, bullet);
  }

  // Harm

  destroyEnemy(enemy) {
    this.remove(this.enemies, enemy);
    state.score += KINDS[enemy.kind].points;
    if (enemy.kind === "X") this.bossDestroyed = true;
    if (enemy.squad !== null && --this.squadsLeft[enemy.squad] === 0) {
      const kind = SQUADS[enemy.squad].leaves;
      this.addThing(this.drops, { kind, col: enemy.col, row: enemy.row, born: state.steps }, 8, 8, DROP_COLORS[kind]);
    }
  }

  harm(enemy, amount) {
    if (enemy.kind === "X" && state.guard > 0) return;
    const before = enemy.health;
    enemy.health -= amount;
    if (enemy.kind === "X") {
      for (const limit of [24, 12]) {
        if (before > limit && enemy.health <= limit) {
          enemy.health = limit;
          this.beginPhase(limit);
          return;
        }
      }
    }
    if (enemy.health <= 0) this.destroyEnemy(enemy);
  }

  beginPhase(limit) {
    state.guard = 8;
    this.clearBullets();
    this.helpers = limit === 24 ? [["D", 2], ["D", 13]] : [["W", 0], ["W", 15]];
  }

  /** Lets a shot hit what is in its square. */
  tryHit(shot) {
    const enemy = this.enemies.find((e) =>
      shot.col >= e.col && shot.col < e.col + e.width && shot.row >= e.row && shot.row < e.row + e.height);
    if (!enemy) return false;
    this.remove(this.shots, shot);
    this.harm(enemy, 1);
    return true;
  }

  // The parts of a step

  step() {
    state.steps++;
    if (state.safe > 0) state.safe--;
    if (state.guard > 0) state.guard--;
    this.moveShip();
    this.useBomb();
    this.moveShots();
    this.fire();
    for (const enemy of [...this.enemies]) this.act(enemy);
    for (const shot of [...this.shots]) this.tryHit(shot);
    this.moveBullets();
    this.moveDrops();
    this.come();
    this.take();
    this.touch();
    this.finish();
  }

  moveShip() {
    const { up, down, left, right } = this.keys;
    const [col, row] = state.ship;
    state.ship = [
      Phaser.Math.Clamp(col + (right.isDown ? 1 : 0) - (left.isDown ? 1 : 0), 0, COLS - 1),
      Phaser.Math.Clamp(row + (down.isDown ? 1 : 0) - (up.isDown ? 1 : 0), 6, ROWS - 1),
    ];
  }

  useBomb() {
    const pressed = this.keys.b.isDown && !this.bHeld;
    this.bHeld = this.keys.b.isDown;
    if (!pressed || state.bombs === 0) return;
    state.bombs--;
    this.clearBullets();
    for (const enemy of [...this.enemies]) this.harm(enemy, 3);
  }

  moveShots() {
    for (const shot of [...this.shots]) {
      for (let i = 0; i < 2; i++) {
        shot.row--;
        if (shot.row < 0) {
          this.remove(this.shots, shot);
          break;
        }
        if (this.tryHit(shot)) break;
      }
    }
  }

  fire() {
    this.fired = this.keys.a.isDown && !this.fired;
    if (!this.fired) return;
    const [col, row] = state.ship;
    for (const d of [[0], [-1, 1], [-1, 0, 1]][state.power - 1]) {
      if (inField(col + d, row)) this.addThing(this.shots, { col: col + d, row }, 6, 10, 0x4cc9f0);
    }
  }

  act(enemy) {
    if (enemy.kind === "X" && state.guard > 0) return;
    enemy.age++;
    if (enemy.kind === "D") enemy.row++;
    else if (enemy.kind === "W") this.actWeaver(enemy);
    else if (enemy.kind === "G") this.actGunner(enemy);
    else this.actBoss(enemy);
    if (enemy.row < 0 || enemy.row >= ROWS) this.remove(this.enemies, enemy);
  }

  sideways(enemy) {
    const next = enemy.col + enemy.dir;
    if (next < 0 || next + enemy.width > COLS) enemy.dir = -enemy.dir;
    enemy.col += enemy.dir;
  }

  aim(col) {
    return Math.sign(state.ship[0] - col);
  }

  actWeaver(enemy) {
    if (enemy.age % 4 === 0) enemy.row++;
    else this.sideways(enemy);
    if (enemy.age % 6 === 0) this.addBullet(enemy.col, enemy.row + 1, this.aim(enemy.col));
  }

  actGunner(enemy) {
    if (enemy.age <= 3) enemy.row++;
    if (enemy.age >= 28) enemy.row--;
    if (enemy.age % 6 === 0 && enemy.age <= 24) this.addBullet(enemy.col, enemy.row + 1, 0);
  }

  actBoss(boss) {
    const { age } = boss;
    const phase = boss.health > 24 ? 1 : boss.health > 12 ? 2 : 3;
    if (phase === 3 || age % 2 === 0) this.sideways(boss);
    const [left, middle, right] = [boss.col, boss.col + 1, boss.col + 2];
    if (phase === 1 && age % 6 === 0) {
      for (const col of [left, middle, right]) this.addBullet(col, 2, 0);
    } else if (phase === 2 && age % 4 === 0) {
      for (const col of [left, right]) this.addBullet(col, 2, this.aim(col));
    } else if (phase === 3 && age % 5 === 0) {
      this.addBullet(left, 2, -1);
      this.addBullet(middle, 2, 0);
      this.addBullet(right, 2, 1);
    }
  }

  moveBullets() {
    for (const bullet of [...this.bullets]) {
      if (bullet.born === state.steps) continue;
      bullet.row++;
      bullet.col += bullet.dir;
      if (!inField(bullet.col, bullet.row)) this.remove(this.bullets, bullet);
    }
  }

  moveDrops() {
    if (state.steps % 2 !== 0) return;
    for (const drop of [...this.drops]) {
      if (drop.born === state.steps) continue;
      drop.row++;
      if (drop.row >= ROWS) this.remove(this.drops, drop);
    }
  }

  come() {
    SQUADS.forEach(({ first, kind, columns }, squad) => {
      const member = (state.steps - first) / 2;
      if (columns[member] !== undefined) this.addEnemy(kind, columns[member], squad);
    });
    for (const [kind, col] of this.helpers) this.addEnemy(kind, col);
    this.helpers = [];
    if (state.steps >= LAST_COMING && this.enemies.length === 0 && !this.bossCame) {
      this.bossCame = true;
      this.addEnemy("X", 6);
    }
  }

  withShip(thing) {
    return thing.col === state.ship[0] && thing.row === state.ship[1];
  }

  take() {
    for (const drop of [...this.drops]) {
      if (!this.withShip(drop) || drop.born === state.steps) continue;
      this.remove(this.drops, drop);
      if (drop.kind === "W" && state.power < 3) state.power++;
      else if (drop.kind === "S" && !state.shield) state.shield = true;
      else if (drop.kind === "B" && state.bombs < 3) state.bombs++;
      else state.score += 50;
    }
  }

  touch() {
    if (state.safe > 0) return;
    const bullets = this.bullets.filter((b) => this.withShip(b));
    const enemies = this.enemies.filter((e) => this.withShip(e));
    if (bullets.length + enemies.length === 0) return;
    for (const bullet of bullets) this.remove(this.bullets, bullet);
    for (const enemy of enemies) this.destroyEnemy(enemy);
    if (state.shield) {
      state.shield = false;
      state.safe = 4;
      return;
    }
    state.lives--;
    this.clearBullets();
    state.power = 1;
    state.safe = 10;
    state.ship = [...FIRST_SQUARE];
  }

  finish() {
    if (state.score >= 300 && !this.extraLife) {
      this.extraLife = true;
      state.lives++;
    }
    if (state.lives === 0) state.over = true;
    else if (this.bossDestroyed) state.won = true;
  }

  publish() {
    const text = (list, one) => list.map(one).join(" ");
    const place = (o) => `${o.col},${o.row}`;
    state.enemies = text(this.enemies, (e) => `${e.kind}${place(e)}:${e.health}`);
    state.shots = text(this.shots, place);
    state.bullets = text(this.bullets, place);
    state.drops = text(this.drops, (d) => d.kind + place(d));

    this.shipView.setPosition(px(state.ship[0]), py(state.ship[1])).setFillStyle(state.shield ? 0x00f5d4 : 0xffffff);
    for (const thing of this.things) {
      const boss = thing.kind === "X";
      thing.view.setPosition(px(thing.col) + (boss ? 14 : 0), py(thing.row) + (boss ? 7 : 0));
      if (boss) thing.view.setFillStyle(state.guard > 0 ? 0x6c757d : KINDS.X.color);
    }
    this.texts[0].setText("SCORE " + state.score);
    this.texts[1].setText("LIVES " + state.lives);
    this.texts[2].setText("BOMBS " + state.bombs);
  }

  update() {
    const aPressed = this.keys.a.isDown && !this.aWasDown;
    this.aWasDown = this.keys.a.isDown;
    if (state.over || state.won) {
      if (aPressed) this.newGame();
    } else if (++this.ticks % TICKS_PER_STEP === 0) {
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
