const COLS = 40, ROWS = 20, LAST_STEP = 200;
const KINDS = {
  c: { health: 1, every: 2, bite: 1, worth: 1, color: 0x80ed99 },
  b: { health: 1, every: 1, bite: 1, worth: 2, color: 0xc77dff },
  g: { health: 4, every: 3, bite: 2, worth: 3, color: 0xff4d4d },
};
const ORDER = ["c", "c", "b", "c", "g", "b", "c", "b"];
const COLORS = { player: 0xffffff, shot: 0xffff66, gem: 0x4cc9f0, magnet: 0xff9f1c };

const distance = (a, b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
const same = (a, b) => a.col === b.col && a.row === b.row;
const clamp = (v, max) => Math.min(max, Math.max(0, v));
function moveTowards(thing, target) {
  thing.col += Math.sign(target.col - thing.col);
  thing.row += Math.sign(target.row - thing.row);
}

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.pool = [];
    this.text = this.add.text(4, 3, "", { fontSize: "12px", color: "#ffffff" });
    this.bWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    Object.assign(state, { steps: 0, health: 6, level: 1, points: 0, bombs: 1, destroyed: 0, over: false, won: false });
    this.ticks = 0;
    this.player = { col: 20, row: 10 };
    this.monsters = [];
    this.shots = [];
    this.gems = [];
    this.magnets = [];
    this.pace = 5;
    this.barrels = 1;
    this.reach = 2;
    this.lastShot = -100;
    this.lastBite = -100;
    this.aWasHeld = false;
    this.arrived = 0;
  }

  addMonster(kind, col, row) {
    this.monsters.push({ kind, col, row, health: KINDS[kind].health, gone: false });
  }

  damage(monster, amount) {
    monster.health -= amount;
    if (monster.health > 0) return;
    monster.gone = true;
    this.monsters.splice(this.monsters.indexOf(monster), 1);
    state.destroyed++;
    const { col, row, kind } = monster;
    if (state.destroyed % 12 === 0) this.magnets.push({ col, row });
    else this.gems.push({ col, row, worth: KINDS[kind].worth, step: state.steps, flying: false });
    if (kind === "g") {
      if (col > 0) this.addMonster("c", col - 1, row);
      if (col < COLS - 1) this.addMonster("c", col + 1, row);
    }
  }

  // All monsters within a distance, the nearest first. Sorting keeps the oldest first among equals.
  byDistance(from, limit = Infinity) {
    return this.monsters.filter((m) => distance(m, from) <= limit).sort((a, b) => distance(a, from) - distance(b, from));
  }

  levelUp() {
    state.level++;
    switch (state.level % 5) {
      case 2: this.pace--; break;
      case 3: this.barrels++; break;
      case 4: this.reach++; break;
      case 0: state.health += 2; break;
      case 1: state.bombs++; break;
    }
  }

  step() {
    const n = ++state.steps;
    const held = (name) => (this.keys[name].isDown ? 1 : 0);

    // 1. Player
    this.player.col = clamp(this.player.col + held("right") - held("left"), COLS - 1);
    this.player.row = clamp(this.player.row + held("down") - held("up"), ROWS - 1);

    // 2. Bomb
    const a = held("a") === 1;
    if (a && !this.aWasHeld && state.bombs > 0) {
      state.bombs--;
      for (const m of this.monsters.filter((m) => distance(m, this.player) <= 4)) this.damage(m, 3);
    }
    this.aWasHeld = a;

    // 3. Magnets
    const others = this.magnets.filter((m) => !same(m, this.player));
    if (others.length < this.magnets.length) for (const gem of this.gems) gem.flying = true;
    this.magnets = others;

    // 4. Gems
    this.gems = this.gems.filter((gem) => this.moveGem(gem));

    // 5. Shots fly
    this.shots = this.shots.filter((shot) => this.moveShot(shot));

    // 6. Shooting
    if (n - this.lastShot >= this.pace) {
      const targets = this.byDistance(this.player, 12).slice(0, this.barrels);
      for (const target of targets) this.shots.push({ col: this.player.col, row: this.player.row, target, age: 0 });
      if (targets.length > 0) this.lastShot = n;
    }

    // 7. Monsters walk
    for (const m of this.monsters) if (n % KINDS[m.kind].every === 0) this.walk(m);

    // 8. Bites
    const biting = this.monsters.filter((m) => same(m, this.player));
    if (biting.length > 0 && n - this.lastBite > 5) {
      for (const m of biting) state.health -= KINDS[m.kind].bite;
      state.health = Math.max(0, state.health);
      for (const m of biting) if (m.kind === "b") m.gone = true;
      this.monsters = this.monsters.filter((m) => !m.gone);
      this.lastBite = n;
    }

    // 9. New monsters
    if (n % 4 === 0) for (let i = 0; i < Math.ceil(n / 40); i++) this.arrive();

    // 10. End
    if (state.health === 0) state.over = true;
    else if (n === LAST_STEP) state.won = true;
  }

  // Returns whether the gem is still there
  moveGem(gem) {
    if (distance(gem, this.player) <= this.reach) gem.flying = true;
    if (!gem.flying) return state.steps < gem.step + 30;
    for (let i = 0; i < 2; i++) if (!same(gem, this.player)) moveTowards(gem, this.player);
    if (!same(gem, this.player)) return true;
    state.points += gem.worth;
    const price = 3 + 2 * state.level;
    if (state.points >= price) {
      state.points -= price;
      this.levelUp();
    }
    return false;
  }

  // Returns whether the shot is still there
  moveShot(shot) {
    for (let i = 0; i < 3; i++) {
      if (shot.target.gone) shot.target = this.byDistance(shot)[0];
      if (!shot.target) return false;
      moveTowards(shot, shot.target);
      const victim = this.monsters.find((m) => same(m, shot));
      if (victim) {
        this.damage(victim, 1);
        return false;
      }
    }
    shot.age++;
    return shot.age < 4;
  }

  walk(m) {
    const dc = Math.sign(this.player.col - m.col);
    const dr = Math.sign(this.player.row - m.row);
    const free = (col, row) => !this.monsters.some((o) => o !== m && o.col === col && o.row === row);
    for (const [x, y] of [[dc, dr], [dc, 0], [0, dr]]) {
      if (m.kind === "b" || free(m.col + x, m.row + y)) {
        m.col += x;
        m.row += y;
        return;
      }
    }
  }

  arrive() {
    const n = ++this.arrived;
    const kind = ORDER[(n - 1) % ORDER.length];
    const col = (n * 13 + 5) % COLS, row = (n * 7 + 3) % ROWS;
    if (n % 4 === 1) this.addMonster(kind, col, 0);
    if (n % 4 === 2) this.addMonster(kind, COLS - 1, row);
    if (n % 4 === 3) this.addMonster(kind, col, ROWS - 1);
    if (n % 4 === 0) this.addMonster(kind, 0, row);
  }

  publish() {
    const text = (list, extra = () => []) => list.map((o) => [o.col, o.row, ...extra(o)].join(",")).join(" ");
    state.player = [this.player.col, this.player.row];
    state.monsters = this.monsters.map((m) => [m.kind, m.col, m.row, m.health].join(",")).join(" ");
    state.shots = text(this.shots);
    state.magnets = text(this.magnets);
    state.gems = text(this.gems, (g) => [g.worth]);

    const shown = [
      ...this.gems.map((o) => [o, COLORS.gem]), ...this.magnets.map((o) => [o, COLORS.magnet]),
      ...this.monsters.map((o) => [o, KINDS[o.kind].color]), ...this.shots.map((o) => [o, COLORS.shot]), [this.player, COLORS.player],
    ];
    while (this.pool.length < shown.length) this.pool.push(this.add.rectangle(0, 0, 6, 6, 0xffffff));
    this.pool.forEach((view, i) => {
      view.setVisible(i < shown.length);
      if (i >= shown.length) return;
      const [thing, color] = shown[i];
      view.setPosition(8 * thing.col + 4, 20 + 8 * thing.row + 4).setFillStyle(color);
    });
    this.text.setText(`HEALTH ${state.health}  LEVEL ${state.level}  BOMBS ${state.bombs}`);
  }

  update() {
    const bPressed = this.keys.b.isDown && !this.bWasDown;
    this.bWasDown = this.keys.b.isDown;
    if (state.over || state.won) {
      if (bPressed) this.newGame();
    } else if (++this.ticks % 6 === 0) {
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
