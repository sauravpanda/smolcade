const GOAL = 300;
const PIECES = [
  { length: 8, gaps: [], things: "o2,0 o3,0 o4,0 o5,0" },
  { length: 11, gaps: [4, 5, 6], things: "o4,3 o5,3 o6,3" },
  { length: 11, gaps: [], things: "c4,0 c8,0 o8,1" },
  { length: 10, gaps: [], things: "b4,1 o4,0 b5,1 o5,0" },
  { length: 12, gaps: [], things: "c5,0 c5,1 o5,2 o6,2" },
  { length: 13, gaps: [], things: "m3,0 o6,4 o7,5 o8,4 o9,0" },
  { length: 13, gaps: [5, 6, 7, 8], things: "s6,4 o10,0" },
  { length: 14, gaps: [], things: "f9,1 o4,1 f13,0 o11,3" },
];
const COLORS = { c: 0xb5651d, b: 0xff4d4d, f: 0xc77dff, o: 0xffd166, m: 0xf72585, s: 0x4cc9f0 };

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", a: "SPACE" });
    this.graphics = this.add.graphics();
    this.scoreText = this.add.text(8, 3, "", { fontSize: "12px", color: "#ffffff" });
    this.livesText = this.add.text(230, 3, "", { fontSize: "12px", color: "#ffffff" });
    this.aWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    this.things = [];
    this.gaps = [];
    this.number = 55;
    this.nextPiece = 10;
    this.upWasHeld = false;
    this.secondJump = true;
    Object.assign(state, {
      steps: 0, distance: 0, height: 0, rise: 0, ducking: false, lives: 3, coins: 0, streak: 0, score: 0,
      magnet: 0, shield: false, safe: 0, over: false, won: false,
    });
    this.addPieces();
  }

  addPieces() {
    while (this.nextPiece <= state.distance + 16) {
      this.number = (this.number * 13 + 7) % 64;
      const piece = PIECES[Math.floor(this.number / 8)];
      for (const gap of piece.gaps) this.gaps.push(this.nextPiece + gap);
      for (const text of piece.things.split(" ")) {
        const [col, height] = text.slice(1).split(",").map(Number);
        this.things.push({ kind: text[0], col: this.nextPiece + col, height });
      }
      this.nextPiece += piece.length;
    }
  }

  stands() {
    if (state.rise > 0) return false;
    if (state.height === 0 && !this.gaps.includes(state.distance)) return true;
    return this.things.some((t) => t.kind === "c" && t.col === state.distance && t.height === state.height - 1);
  }

  inRunner(thing) {
    const above = thing.height - state.height;
    return thing.col === state.distance && (above === 0 || (above === 1 && !state.ducking));
  }

  remove(thing) {
    this.things = this.things.filter((t) => t !== thing);
  }

  loseLife() {
    state.lives = Math.max(0, state.lives - 1);
    state.streak = 0;
  }

  hit() {
    if (state.safe > 0) return;
    if (state.shield) state.shield = false;
    else this.loseLife();
    state.safe = 6;
  }

  collect(coin) {
    this.remove(coin);
    state.coins++;
    state.streak++;
    state.score += state.streak <= 5 ? 1 : state.streak <= 10 ? 2 : 3;
    if (state.coins % 15 === 0 && state.lives > 0 && state.lives < 3) state.lives++;
  }

  // Meets one thing. Returns true if the runner bounces off it.
  meet(thing, movingDown) {
    switch (thing.kind) {
      case "o":
        this.collect(thing);
        break;
      case "m":
        this.remove(thing);
        state.magnet = 12;
        break;
      case "s":
        this.remove(thing);
        state.shield = true;
        break;
      case "c":
        this.remove(thing);
        if (state.ducking) state.score += 5;
        else this.hit();
        break;
      case "b":
        this.hit();
        break;
      case "f":
        if (movingDown) {
          this.remove(thing);
          state.score += 10;
          return true;
        }
        if (state.safe === 0) this.remove(thing);
        this.hit();
        break;
    }
    return false;
  }

  meetAll(movingDown = false) {
    let bounce = false;
    for (const thing of this.things.filter((t) => this.inRunner(t))) {
      if (this.meet(thing, movingDown)) bounce = true;
    }
    return bounce;
  }

  buttons() {
    const up = this.keys.up.isDown;
    const pressed = up && !this.upWasHeld;
    this.upWasHeld = up;
    state.ducking = this.keys.down.isDown;
    if (state.ducking) {
      if (!this.stands()) state.rise = -2;
    } else if (pressed) {
      if (this.stands()) {
        state.rise = 2;
      } else if (this.secondJump) {
        state.rise = 2;
        this.secondJump = false;
      }
    }
  }

  run() {
    let columns = 1;
    if (state.distance >= 180) columns = 2;
    else if (state.distance >= 80 && state.steps % 2 === 0) columns = 2;
    for (let i = 0; i < columns; i++) {
      state.distance++;
      this.meetAll();
    }
  }

  changeHeight() {
    for (let i = 0; i < state.rise && state.height < 6; i++) {
      state.height++;
      this.meetAll();
    }
    for (let left = -state.rise; left > 0 && !this.stands(); left--) {
      state.height--;
      if (state.height < 0) {
        this.loseLife();
        state.height = 4;
        state.rise = 0;
        state.safe = 6;
        this.secondJump = true;
        return;
      }
      if (this.meetAll(true)) {
        state.rise = 2;
        this.secondJump = true;
        return;
      }
    }
    if (this.stands()) {
      state.rise = 0;
      this.secondJump = true;
    } else {
      state.rise = Math.max(-2, state.rise - 1);
    }
  }

  step() {
    state.steps++;
    this.buttons();
    this.run();
    this.changeHeight();

    if (state.steps % 2 === 0) {
      for (const bird of this.things.filter((t) => t.kind === "f")) {
        bird.col--;
        if (this.inRunner(bird)) this.meet(bird, false);
      }
    }

    if (state.magnet > 0) {
      const near = this.things.filter((t) => t.kind === "o" && t.col >= state.distance && t.col <= state.distance + 3);
      for (const coin of near) this.collect(coin);
      state.magnet--;
    }

    if (state.safe > 0) state.safe--;

    const first = state.distance - 3;
    if (this.things.some((t) => t.kind === "o" && t.col < first)) state.streak = 0;
    this.things = this.things.filter((t) => t.col >= first);
    this.gaps = this.gaps.filter((col) => col >= first);
    this.addPieces();

    if (state.lives === 0) {
      state.over = true;
    } else if (state.distance >= GOAL) {
      state.won = true;
      state.score += 50 * state.lives;
    }
  }

  publish() {
    state.things = this.things.map((t) => `${t.kind}${t.col},${t.height}`).join(" ");
    state.gaps = this.gaps.join(" ");

    const g = this.graphics.clear();
    const x = (col) => 16 * (col - state.distance + 3);
    const y = (height) => 132 - 16 * height;
    for (let col = state.distance - 3; col <= state.distance + 16; col++) {
      if (!this.gaps.includes(col)) g.fillStyle(0x5c946e).fillRect(x(col), 148, 16, 16);
    }
    for (const t of this.things) g.fillStyle(COLORS[t.kind]).fillRect(x(t.col) + 1, y(t.height) + 1, 14, 14);
    g.fillStyle(0xffffff);
    g.fillRect(49, y(state.height) + 1, 14, 14);
    if (!state.ducking) g.fillRect(49, y(state.height + 1) + 1, 14, 15);
    this.scoreText.setText("SCORE " + state.score);
    this.livesText.setText("LIVES " + state.lives);
  }

  update() {
    const aPressed = this.keys.a.isDown && !this.aWasDown;
    this.aWasDown = this.keys.a.isDown;
    if (state.over || state.won) {
      if (aPressed) this.newGame();
    } else if (++this.ticks % 6 === 0) {
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
