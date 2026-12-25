const TICKS_PER_STEP = 15;
const LAST_SQUARE = 24;
const PLACES = [[3, 2], [6, 2], [8, 2], [10, 3], [6, 5], [2, 5]];
const LEVELS = [
  null,
  { price: 5, refund: 2, damage: 1, reach: 2, color: 0x4cc9f0 },
  { price: 8, refund: 6, damage: 3, reach: 3, color: 0xff9f1c },
];
const KINDS = {
  w: { health: 4, reward: 2, size: 12, color: 0xff5c5c, depth: 4, stride: () => 1 },
  r: { health: 2, reward: 1, size: 8, color: 0xffff66, depth: 5, stride: () => 2 },
  g: { health: 12, reward: 5, size: 16, color: 0xc77dff, depth: 3, stride: (step) => (step % 2 === 0 ? 1 : 0) },
};
const WAVE = "wwrwrrgwwrgrwrgg";

// Column and row of a path square, 1 to 24.
function squareAt(n) {
  if (n <= 10) return [n - 1, 1];
  if (n <= 13) return [9, n - 9];
  if (n <= 19) return [22 - n, 4];
  if (n <= 21) return [3, n - 15];
  return [n - 18, 6];
}
const centreX = (column) => 30 + 20 * column;
const centreY = (row) => 40 + 20 * row;

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ a: "SPACE", b: "X" });
    this.wasDown = false;
    for (let n = 1; n <= LAST_SQUARE; n++) {
      const [c, r] = squareAt(n);
      this.add.rectangle(centreX(c), centreY(r), 20, 20, 0x8a7350);
    }
    this.towerBoxes = PLACES.map(([c, r]) => {
      this.add.rectangle(centreX(c), centreY(r), 18, 18, 0x4a6572);
      return this.add.rectangle(centreX(c), centreY(r), 12, 12, 0xffffff).setVisible(false);
    });
    const style = { fontSize: "14px", color: "#ffffff" };
    this.moneyText = this.add.text(20, 8, "", style);
    this.livesText = this.add.text(220, 8, "", style);
    this.foes = [];
    this.newGame();
    this.show();
  }

  newGame() {
    for (const foe of this.foes) foe.box.destroy();
    this.foes = [];
    this.ticks = 0;
    this.rested = PLACES.map(() => true); // did not shoot in the step before
    Object.assign(state, {
      steps: 0, money: 12, lives: 5, towers: [0, 0, 0, 0, 0, 0],
      selling: false, enemies: "", destroyed: 0, over: false, won: false,
    });
  }

  update() {
    // Read all of them every tick, so that no old press is left over.
    const pressedA = Phaser.Input.Keyboard.JustDown(this.keys.a);
    const pressedB = Phaser.Input.Keyboard.JustDown(this.keys.b);
    const pointer = this.input.activePointer;
    const touched = pointer.isDown && !this.wasDown;
    this.wasDown = pointer.isDown;

    if (state.over || state.won) {
      if (pressedA) this.newGame();
    } else {
      if (pressedB) state.selling = !state.selling;
      if (touched) this.touch(pointer.x, pointer.y);
      if (++this.ticks % TICKS_PER_STEP === 0) this.step();
    }
    this.show();
  }

  touch(x, y) {
    const column = Math.floor((x - 20) / 20), row = Math.floor((y - 30) / 20);
    const i = PLACES.findIndex(([c, r]) => c === column && r === row);
    if (i < 0) return;
    const level = state.towers[i];
    if (state.selling) {
      if (level === 0) return;
      state.money += LEVELS[level].refund;
      state.towers[i] = 0;
      this.rested[i] = true;
    } else {
      const next = LEVELS[level + 1];
      if (!next || state.money < next.price) return;
      state.money -= next.price;
      state.towers[i] = level + 1;
    }
  }

  step() {
    const now = ++state.steps;
    for (const foe of this.foes) foe.square += foe.kind.stride(now);
    for (const foe of this.foes.filter((f) => f.square > LAST_SQUARE)) {
      this.remove(foe);
      state.lives = Math.max(0, state.lives - 1);
    }

    const index = (now - 5) / 3;
    if (WAVE[index]) {
      const kind = KINDS[WAVE[index]];
      const box = this.add.rectangle(0, 0, kind.size, kind.size, kind.color).setDepth(kind.depth);
      this.foes.push({ kind, square: 1, health: kind.health, box });
    }

    state.towers.forEach((level, i) => {
      const ready = this.rested[i];
      this.rested[i] = true;
      if (level > 0 && ready && this.shoot(PLACES[i], LEVELS[level])) this.rested[i] = false;
    });

    if (state.lives <= 0) state.over = true;
    else if (index >= WAVE.length - 1 && this.foes.length === 0) state.won = true;
  }

  shoot([column, row], { damage, reach }) {
    const near = this.foes.filter((foe) => {
      const [c, r] = squareAt(foe.square);
      return (c - column) ** 2 + (r - row) ** 2 <= reach * reach;
    });
    if (near.length === 0) return false;
    const furthest = Math.max(...near.map((foe) => foe.square));
    const foe = near.find((f) => f.square === furthest);
    foe.health -= damage;
    if (foe.health <= 0) {
      this.remove(foe);
      state.money += foe.kind.reward;
      state.destroyed++;
    }
    return true;
  }

  remove(foe) {
    foe.box.destroy();
    this.foes = this.foes.filter((f) => f !== foe);
  }

  show() {
    state.enemies = this.foes.map((f) => f.square + ":" + f.health).join(" ");
    for (const foe of this.foes) {
      const [c, r] = squareAt(foe.square);
      foe.box.setPosition(centreX(c), centreY(r));
    }
    this.towerBoxes.forEach((box, i) => {
      const level = state.towers[i];
      box.setVisible(level > 0);
      if (level > 0) box.setFillStyle(LEVELS[level].color);
    });
    this.moneyText.setText("Money " + state.money);
    this.livesText.setText("Lives " + state.lives);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
