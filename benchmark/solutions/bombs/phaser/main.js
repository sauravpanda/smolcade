const LAYOUT = [
  "###########",
  "#P..x....M#",
  "#.#x#.#x#.#",
  "#..x..x...#",
  "#x#.#x#.#x#",
  "#M...x..x.#",
  "###########",
];
const MOVES = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const BUTTONS = { up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" };
const GONE = -1;

const id = (c, r) => r * 11 + c;
const POWER_UPS = [id(3, 2), id(6, 3)];
const px = (c) => 60 + c * 20;
const py = (r) => 40 + r * 20;

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys(BUTTONS);
    this.crateShapes = new Map();
    this.powerShapes = new Map();
    LAYOUT.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === "#") this.add.rectangle(px(c), py(r), 20, 20, 0x6c7a96);
      if (ch === "x") this.crateShapes.set(id(c, r), this.add.rectangle(px(c), py(r), 18, 18, 0xb5793a));
      if (POWER_UPS.includes(id(c, r))) this.powerShapes.set(id(c, r), this.add.rectangle(px(c), py(r), 10, 10, 0x38e07b));
    }));
    const two = (make) => [make(), make()];
    this.bombShapes = two(() => this.add.rectangle(0, 0, 18, 18, 0xe63946));
    this.monsterShapes = two(() => this.add.rectangle(0, 0, 14, 14, 0xd65cff));
    this.playerShape = this.add.rectangle(0, 0, 12, 12, 0x2f9bff);
    this.bombTexts = two(() => this.add.text(0, 0, "", { fontSize: "12px", color: "#ffffff" }).setOrigin(0.5));
    this.scoreText = this.add.text(50, 9, "", { fontSize: "12px", color: "#ffffff" });
    this.livesText = this.add.text(190, 9, "", { fontSize: "12px", color: "#ffffff" });
    this.newGame();
    this.draw();
  }

  newGame() {
    this.crates = new Set(this.crateShapes.keys());
    this.powers = new Set();
    this.bombs = [];
    this.headings = [-1, 1];
    Object.assign(state, {
      player: [1, 1], monsters: [[9, 1], [1, 5]],
      turns: 0, score: 0, lives: 3, reach: 2, over: false, won: false,
    });
    this.reportMaze();
  }

  reportMaze() {
    state.maze = LAYOUT.map((row, r) => [...row].map((ch, c) => {
      if (ch === "#") return "#";
      const bomb = this.bombOn(c, r);
      if (bomb) return String(bomb.number);
      if (this.crates.has(id(c, r))) return "x";
      return this.powers.has(id(c, r)) ? "+" : ".";
    }).join(""));
  }

  isWall(c, r) { return LAYOUT[r][c] === "#"; }
  bombOn(c, r) { return this.bombs.find((b) => b.c === c && b.r === r); }
  isFree(c, r) { return !this.isWall(c, r) && !this.crates.has(id(c, r)) && !this.bombOn(c, r); }

  update() {
    // Ask every key on every tick, so that no old press is left for later.
    const pressed = Object.keys(BUTTONS).filter((b) => Phaser.Input.Keyboard.JustDown(this.keys[b]));
    if (state.over || state.won) {
      if (pressed.includes("a")) this.newGame();
    } else {
      for (const button of pressed) {
        if (!state.over && !state.won && this.act(button)) this.restOfTurn();
      }
    }
    this.draw();
  }

  // Part 1 of a turn. False if the button did nothing.
  act(button) {
    const [c, r] = state.player;
    if (button === "b") return true;
    if (button === "a") {
      if (this.bombs.length === 2 || this.bombOn(c, r)) return false;
      this.bombs.push({ c, r, number: 5 });
      return true;
    }
    const to = [c + MOVES[button][0], r + MOVES[button][1]];
    if (!this.isFree(...to)) return false;
    state.player = to;
    if (this.powers.delete(id(...to))) state.reach++;
    return true;
  }

  restOfTurn() {
    state.turns++;
    this.hitThisTurn = false;
    this.meetMonsters();

    this.bombs.forEach((b) => { b.number--; });
    const covered = this.blasts();
    for (const square of [...this.crates]) {
      if (!covered.has(square)) continue;
      this.crates.delete(square);
      if (POWER_UPS.includes(square)) this.powers.add(square);
      state.score++;
    }
    state.monsters = state.monsters.map(([c, r]) => {
      if (c === GONE || !covered.has(id(c, r))) return [c, r];
      state.score += 5;
      return [GONE, GONE];
    });
    if (covered.has(id(...state.player))) this.hitPlayer();

    state.monsters.forEach((m, i) => {
      if (m[0] === GONE) return;
      if (this.isFree(m[0] + this.headings[i], m[1])) m[0] += this.headings[i];
      else this.headings[i] *= -1;
    });
    this.meetMonsters();

    if (state.lives === 0) state.over = true;
    else if (state.monsters.every((m) => m[0] === GONE)) state.won = true;
    this.reportMaze();
  }

  // Explodes what is due, with chains, and returns the covered squares.
  blasts() {
    const covered = new Set();
    let exploding = this.bombs.filter((b) => b.number === 0);
    while (exploding.length > 0) {
      this.bombs = this.bombs.filter((b) => !exploding.includes(b));
      for (const { c, r } of exploding) {
        covered.add(id(c, r));
        for (const [dc, dr] of Object.values(MOVES)) {
          for (let n = 1; n <= state.reach; n++) {
            const x = c + dc * n, y = r + dr * n;
            if (this.isWall(x, y)) break;
            covered.add(id(x, y));
            if (this.crates.has(id(x, y))) break;
          }
        }
      }
      exploding = this.bombs.filter((b) => covered.has(id(b.c, b.r)));
    }
    return covered;
  }

  meetMonsters() {
    if (state.monsters.some(([c, r]) => c === state.player[0] && r === state.player[1])) this.hitPlayer();
  }

  hitPlayer() {
    if (this.hitThisTurn) return;
    this.hitThisTurn = true;
    state.lives--;
    state.player = [1, 1];
  }

  draw() {
    this.crateShapes.forEach((s, square) => s.setVisible(this.crates.has(square)));
    this.powerShapes.forEach((s, square) => s.setVisible(this.powers.has(square)));
    for (const i of [0, 1]) {
      const bomb = this.bombs[i];
      this.bombShapes[i].setVisible(!!bomb);
      this.bombTexts[i].setVisible(!!bomb);
      if (bomb) {
        this.bombShapes[i].setPosition(px(bomb.c), py(bomb.r));
        this.bombTexts[i].setPosition(px(bomb.c), py(bomb.r)).setText(String(bomb.number));
      }
      const [c, r] = state.monsters[i];
      this.monsterShapes[i].setVisible(c !== GONE);
      if (c !== GONE) this.monsterShapes[i].setPosition(px(c), py(r));
    }
    this.playerShape.setPosition(px(state.player[0]), py(state.player[1]));
    this.scoreText.setText("SCORE " + state.score);
    this.livesText.setText("LIVES " + state.lives);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
