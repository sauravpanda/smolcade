const LAYOUT = [
  "###########",
  "#o.......o#",
  "#.##.#.##.#",
  ".....G.....",
  "#.##.#.##.#",
  "#G...P....#",
  "###########",
];
const COLS = 11;
// Listed in the order in which ties are decided; the opposite of i is (i + 2) % 4.
const DIRS = [
  { name: "up", dc: 0, dr: -1 },
  { name: "left", dc: -1, dr: 0 },
  { name: "down", dc: 0, dr: 1 },
  { name: "right", dc: 1, dr: 0 },
];
const LEFT = 1, RIGHT = 3;
const STEP_TICKS = 15;
const GHOST_START = [
  { at: [5, 3], dir: LEFT, color: 0xff4d6d },
  { at: [1, 5], dir: RIGHT, color: 0x4dff88 },
];
const SCARED_COLOR = 0x5ce1ff;

const opposite = (d) => (d + 2) % 4;
const same = (p, q) => p[0] === q[0] && p[1] === q[1];
const centre = ([c, r]) => [60 + c * 20, 40 + r * 20];

function next([c, r], d) {
  const to = [(c + DIRS[d].dc + COLS) % COLS, r + DIRS[d].dr];
  return LAYOUT[to[1]][to[0]] === "#" ? null : to;
}

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE" });
    this.dots = [];
    LAYOUT.forEach((row, r) => [...row].forEach((ch, c) => {
      const [x, y] = centre([c, r]);
      if (ch === "#") this.add.rectangle(x, y, 20, 20, 0x3a5a9c);
      if (ch === ".") this.dots.push({ at: [c, r], power: false, shape: this.add.rectangle(x, y, 4, 4, 0xffffff) });
      if (ch === "o") this.dots.push({ at: [c, r], power: true, shape: this.add.rectangle(x, y, 10, 10, 0xff9f1c) });
    }));
    this.ghostShapes = GHOST_START.map((g) => this.add.rectangle(0, 0, 16, 16, g.color));
    this.playerShape = this.add.rectangle(0, 0, 12, 12, 0xffe600);
    this.scoreText = this.add.text(50, 9, "", { fontSize: "12px", color: "#ffffff" });
    this.livesText = this.add.text(190, 9, "", { fontSize: "12px", color: "#ffffff" });
    this.newGame();
    this.draw();
  }

  newGame() {
    this.ticks = 0;
    this.dots.forEach((d) => { d.eaten = false; });
    Object.assign(state, { steps: 0, score: 0, lives: 3, scared: 0, dots_left: this.dots.length, over: false, won: false });
    this.backToStarts();
  }

  backToStarts() {
    state.player = [5, 5];
    this.facing = null;
    this.remembered = null;
    state.ghosts = [];
    this.ghostDirs = [];
    this.ghostToStart(0);
    this.ghostToStart(1);
  }

  ghostToStart(i) {
    state.ghosts[i] = [...GHOST_START[i].at];
    this.ghostDirs[i] = GHOST_START[i].dir;
  }

  update() {
    const { JustDown } = Phaser.Input.Keyboard;
    // Ask every key on every tick, so that no old press is left for later.
    const pressed = DIRS.map((d) => JustDown(this.keys[d.name]));
    const again = JustDown(this.keys.a);
    if (state.over || state.won) {
      if (again) this.newGame();
    } else {
      pressed.forEach((down, d) => { if (down) this.remembered = d; });
      this.ticks++;
      if (this.ticks % STEP_TICKS === 0) this.step();
    }
    this.draw();
  }

  step() {
    state.steps++;
    if (state.scared > 0) state.scared--;

    if (this.remembered !== null && next(state.player, this.remembered)) this.facing = this.remembered;
    if (this.facing !== null) state.player = next(state.player, this.facing) || state.player;

    const dot = this.dots.find((d) => !d.eaten && same(d.at, state.player));
    if (dot) {
      dot.eaten = true;
      state.dots_left--;
      state.score += dot.power ? 5 : 1;
      if (dot.power) {
        state.scared = 15;
        this.ghostDirs = this.ghostDirs.map(opposite);
      }
      if (state.dots_left === 0) {
        state.won = true;
        return;
      }
    }

    if (this.meet()) return;
    if (state.scared === 0 || state.steps % 2 === 0) {
      this.moveGhost(0);
      this.moveGhost(1);
    }
    this.meet();
  }

  // True when a life was lost, which ends the step.
  meet() {
    const here = [0, 1].filter((i) => same(state.ghosts[i], state.player));
    if (here.length === 0) return false;
    if (state.scared > 0) {
      here.forEach((i) => {
        state.score += 10;
        this.ghostToStart(i);
      });
      return false;
    }
    state.lives--;
    if (state.lives === 0) state.over = true;
    else this.backToStarts();
    return true;
  }

  moveGhost(i) {
    const scared = state.scared > 0;
    let [tc, tr] = state.player;
    if (i === 1 && !scared && this.facing !== null) {
      tc += DIRS[this.facing].dc * 2;
      tr += DIRS[this.facing].dr * 2;
    }
    const behind = opposite(this.ghostDirs[i]);
    let options = [0, 1, 2, 3].filter((d) => d !== behind && next(state.ghosts[i], d));
    if (options.length === 0) options = [behind];
    const distance = (d) => {
      const [c, r] = next(state.ghosts[i], d);
      return (c - tc) ** 2 + (r - tr) ** 2;
    };
    const wanted = (scared ? Math.max : Math.min)(...options.map(distance));
    const dir = options.find((d) => distance(d) === wanted);
    state.ghosts[i] = next(state.ghosts[i], dir);
    this.ghostDirs[i] = dir;
  }

  draw() {
    this.dots.forEach((d) => d.shape.setVisible(!d.eaten));
    this.playerShape.setPosition(...centre(state.player));
    this.ghostShapes.forEach((s, i) => {
      s.setPosition(...centre(state.ghosts[i]));
      s.setFillStyle(state.scared > 0 ? SCARED_COLOR : GHOST_START[i].color);
    });
    this.scoreText.setText("SCORE " + state.score);
    this.livesText.setText("LIVES " + state.lives);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
