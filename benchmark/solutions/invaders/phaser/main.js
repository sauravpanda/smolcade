const SHIELDS = [3, 7, 12, 16];
const px = (col) => 20 + 14 * col + 7;
const py = (row) => 11 + 14 * row + 7;

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.shieldViews = SHIELDS.map((c) => this.add.rectangle(px(c), py(9), 12, 8, 0x4895ef));
    this.invaderViews = [0xf72585, 0xff9f1c, 0x80ed99].map((color) =>
      Array.from({ length: 5 }, () => this.add.rectangle(0, 0, 10, 10, color)));
    this.shipView = this.add.rectangle(0, py(11), 12, 10, 0xffffff);
    this.bombViews = Array.from({ length: 4 }, () => this.add.rectangle(0, 0, 6, 6, 0xff4d4d));
    this.shotViews = Array.from({ length: 2 }, () => this.add.rectangle(0, 0, 2, 10, 0xffff66));
    this.scoreText = this.add.text(20, 0, "", { fontSize: "10px", color: "#ffffff" });
    this.livesText = this.add.text(240, 0, "", { fontSize: "10px", color: "#ffffff" });
    this.bWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    this.firedAt = null;
    this.shields = [3, 3, 3, 3];
    Object.assign(state, { steps: 0, score: 0, lives: 3, ship: 9, over: false, won: false });
    this.newWave(1);
  }

  newWave(wave) {
    state.wave = wave;
    this.col = 1;
    this.row = wave === 1 ? 0 : 2;
    this.dir = 1;
    this.alive = [0, 1, 2].map(() => Array(5).fill(true));
    this.shots = [];
    this.bombs = [];
  }

  // Every invader that is left, with its square
  living() {
    const list = [];
    this.alive.forEach((places, line) => places.forEach((left, place) => {
      if (left) list.push({ line, place, col: this.col + 2 * place, row: this.row + line });
    }));
    return list;
  }

  // Destroys the invader in the shot's square, if there is one
  shoot(shot) {
    const target = this.living().find((v) => v.col === shot.col && v.row === shot.row);
    if (!target) return false;
    this.alive[target.line][target.place] = false;
    state.score += 30 - 10 * target.line;
    return true;
  }

  // Takes 1 strength from a shield in this square, if there is one
  damageShield({ col, row }) {
    const i = row === 9 ? SHIELDS.indexOf(col) : -1;
    if (i < 0 || this.shields[i] === 0) return false;
    this.shields[i]--;
    return true;
  }

  step() {
    const n = ++state.steps;

    // 1. Ship
    const move = (this.keys.right.isDown ? 1 : 0) - (this.keys.left.isDown ? 1 : 0);
    state.ship = Math.min(19, Math.max(0, state.ship + move));

    // 2. Shots
    this.shots = this.shots.filter((shot) => {
      for (let i = 0; i < 2; i++) {
        shot.row--;
        if (shot.row < 0 || this.shoot(shot) || this.damageShield(shot)) return false;
      }
      return true;
    });

    // 3. Firing
    if (this.keys.a.isDown && this.shots.length < 2 && this.firedAt !== n - 1) {
      this.shots.push({ col: state.ship, row: 10 });
      this.firedAt = n;
    }

    // 4. Marching
    const marchers = this.living();
    const pace = marchers.length > 10 ? 4 : marchers.length > 5 ? 3 : 2;
    if (marchers.length > 0 && n % pace === 0) {
      if (marchers.some((v) => v.col + this.dir < 0 || v.col + this.dir > 19)) {
        this.row++;
        this.dir = -this.dir;
      } else {
        this.col += this.dir;
      }
    }

    // 5. Meeting
    this.shots = this.shots.filter((shot) => !this.shoot(shot));
    for (const v of this.living()) {
      if (v.row === 9 && SHIELDS.includes(v.col)) this.shields[SHIELDS.indexOf(v.col)] = 0;
    }

    // 6. Bombs
    let hit = false;
    this.bombs = this.bombs.filter((bomb) => {
      bomb.row++;
      if (this.damageShield(bomb)) return false;
      if (bomb.row === 11 && bomb.col === state.ship) hit = true;
      return bomb.row <= 11;
    });

    // 7. Dropping
    const left = this.living();
    if (n % 6 === 0 && left.length > 0) {
      let turn = (n / 6) % 5;
      while (!left.some((v) => v.place === turn)) turn = (turn + 1) % 5;
      const lowest = left.filter((v) => v.place === turn).pop(); // lines come top to bottom
      this.bombs.push({ col: lowest.col, row: lowest.row + 1 });
    }

    // 8. Hit
    if (hit) {
      state.lives--;
      this.shots = [];
      this.bombs = [];
    }

    // The end of the step
    if (state.lives === 0 || left.some((v) => v.row >= 10)) state.over = true;
    else if (left.length === 0 && state.wave === 1) this.newWave(2);
    else if (left.length === 0) state.won = true;
  }

  publish() {
    const text = (list) => list.map((o) => o.col + "," + o.row).join(" ");
    state.position = [this.col, this.row];
    state.invaders = this.alive.map((line) => line.map((left) => (left ? "x" : ".")).join(""));
    state.shields = [...this.shields];
    state.shots = text(this.shots);
    state.bombs = text(this.bombs);

    this.shipView.x = px(state.ship);
    this.shieldViews.forEach((view, i) => view.setVisible(this.shields[i] > 0));
    this.invaderViews.forEach((views, line) => views.forEach((view, place) =>
      view.setPosition(px(this.col + 2 * place), py(this.row + line)).setVisible(this.alive[line][place])));
    const show = (views, list) => views.forEach((view, i) => {
      view.setVisible(i < list.length);
      if (i < list.length) view.setPosition(px(list[i].col), py(list[i].row));
    });
    show(this.shotViews, this.shots);
    show(this.bombViews, this.bombs);
    this.scoreText.setText("SCORE " + state.score);
    this.livesText.setText("LIVES " + state.lives);
  }

  update() {
    const bPressed = this.keys.b.isDown && !this.bWasDown;
    this.bWasDown = this.keys.b.isDown;
    if (state.over || state.won) {
      if (bPressed) this.newGame();
    } else if (++this.ticks % 10 === 0) {
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
