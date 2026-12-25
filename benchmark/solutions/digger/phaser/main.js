const MAP = [
  "##############################",
  "#P::o:::::%:::::o::::::::*:::#",
  "#:::*:o:::%::*::::%%%%%%%%:::#",
  "#::::::o::::::::::%s.....%:::#",
  "#:o::::::::%%:::::o......o:*:#",
  "#:%%%:o:*::::::o:::%%%%%%::::#",
  "#:::::::::o:::::::::*::o:::::#",
  "#::......::::::o::::::::....:#",
  "#::.::::.:::*::::::%%%::.::.:#",
  "#::.:*::.:::::::o::::%::m::.:#",
  "#::....f.::%%:::*:::::::....:#",
  "#::::::::::::o::::::o::::::::#",
  "#:o:::*:::......::::*::::o:::#",
  "#::::o::::.::::.:::%%%%::*:::#",
  "#::*::::::m.....::::::::::::c#",
  "##############################",
];
const COLS = 30, ROWS = 16, VIEW_COLS = 16, VIEW_ROWS = 8, SIZE = 20, TOP = 20;
const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
const LOOKS = {
  ":": [20, 20, 0x6b4a2b], "#": [20, 20, 0x8d99ae], "%": [20, 20, 0xb5543c], "o": [16, 16, 0xc9c9c9], "*": [12, 12, 0x4cc9f0],
  "P": [12, 18, 0xffffff], "c": [16, 16, 0x5a3d8a], "E": [18, 18, 0x57e389], "f": [14, 10, 0xffd60a], "m": [10, 14, 0xf72585],
  "s": [20, 20, 0x2a9d3a], "+": [20, 20, 0xff7b00],
};

const isStone = (thing) => thing.kind === "o" || thing.kind === "*";
const isMonster = (thing) => thing.kind === "f" || thing.kind === "m";
const limit = (value, low, high) => Math.max(low, Math.min(high, value));

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", right: "RIGHT", down: "DOWN", left: "LEFT", a: "SPACE", b: "X" });
    this.squares = Array.from({ length: VIEW_COLS * VIEW_ROWS }, (_, i) => this.add.rectangle(
      (i % VIEW_COLS) * SIZE + SIZE / 2, Math.floor(i / VIEW_COLS) * SIZE + SIZE / 2 + TOP, SIZE, SIZE, 0xffffff));
    this.status = this.add.text(4, 3, "", { fontSize: "12px", color: "#ffffff" });
    this.bWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    Object.assign(state, { steps: 0, score: 0, lives: 3, over: false, won: false });
    this.newTry();
  }

  newTry() {
    this.cave = MAP.map((row) => [...row].map((kind) => ({ kind, falling: false, dir: LEFT })));
    this.player = { col: 1, row: 1 };
    this.leaning = null;
    this.lostAt = null;
    this.viewCol = 0;
    this.viewRow = 0;
    state.gems = 0;
    state.time = 240;
  }

  kindAt(col, row) {
    return this.cave[row][col].kind;
  }

  set(col, row, kind, more) {
    this.cave[row][col] = { kind, falling: false, ...more };
  }

  move(col, row, toCol, toRow) {
    this.cave[toRow][toCol] = this.cave[row][col];
    this.set(col, row, ".");
  }

  // The squares that hold a thing of this kind, in reading order
  find(kind) {
    const found = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) if (this.kindAt(col, row) === kind) found.push({ col, row });
    }
    return found;
  }

  step() {
    state.steps++;
    this.putOutFire();
    this.movePlayer();
    if (!state.won) {
      this.moveThings();
      this.growSlime();
      if (this.player) {
        state.time--;
        if (state.time === 0) this.explode(this.player.col, this.player.row);
      }
      if (state.lives === 0) state.over = true;
      else if (this.lostAt !== null && state.steps === this.lostAt + 5) this.newTry();
    }
    this.moveView();
  }

  putOutFire() {
    for (const { col, row } of this.find("+")) {
      const fire = this.cave[row][col];
      if (state.steps - fire.since >= 3) this.set(col, row, fire.ofMoth ? "*" : ".");
    }
  }

  movePlayer() {
    const leaning = this.leaning;
    this.leaning = null;
    if (!this.player) return;
    const held = [this.keys.up, this.keys.right, this.keys.down, this.keys.left].map((key) => key.isDown);
    if (held.filter(Boolean).length !== 1) return;
    const dir = held.indexOf(true);
    const col = this.player.col + DX[dir], row = this.player.row + DY[dir];
    const target = this.cave[row][col];
    const inPlace = this.keys.a.isDown;

    if (target.kind === "." || target.kind === ":" || target.kind === "*") {
      if (target.kind === "*") this.collect();
      if (inPlace) this.set(col, row, ".");
      else this.walk(col, row);
    } else if (inPlace) {
      return;
    } else if (target.kind === "E") {
      this.walk(col, row);
      state.won = true;
      state.score += state.time;
    } else if (target.kind === "o" && !target.falling && DY[dir] === 0 && this.kindAt(col + DX[dir], row) === ".") {
      if (leaning === dir) {
        this.move(col, row, col + DX[dir], row);
        this.walk(col, row);
      } else {
        this.leaning = dir;
      }
    }
  }

  walk(col, row) {
    this.move(this.player.col, this.player.row, col, row);
    this.player = { col, row };
  }

  collect() {
    state.gems++;
    state.score += state.gems > 12 ? 20 : 10;
    if (state.gems === 12) {
      const [exit] = this.find("c");
      this.set(exit.col, exit.row, "E");
    }
  }

  moveThings() {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const thing = this.cave[row][col];
        if (thing.actedIn === state.steps) continue;
        if (isStone(thing)) {
          thing.actedIn = state.steps;
          this.moveStone(thing, col, row);
        } else if (isMonster(thing)) {
          thing.actedIn = state.steps;
          this.moveMonster(thing, col, row);
        }
      }
    }
  }

  moveStone(stone, col, row) {
    const below = this.cave[row + 1][col];
    if (below.kind === ".") {
      stone.falling = true;
      this.move(col, row, col, row + 1);
      return;
    }
    if (stone.falling && (below.kind === "P" || isMonster(below))) {
      this.explode(col, row + 1);
      return;
    }
    if (below.kind === "%" || (isStone(below) && !below.falling)) {
      for (const side of [-1, 1]) {
        if (this.kindAt(col + side, row) === "." && this.kindAt(col + side, row + 1) === ".") {
          stone.falling = true;
          this.move(col, row, col + side, row);
          return;
        }
      }
    }
    stone.falling = false;
  }

  moveMonster(monster, col, row) {
    const near = [UP, RIGHT, DOWN, LEFT].map((dir) => this.kindAt(col + DX[dir], row + DY[dir]));
    if (near.includes("P") || near.includes("s")) {
      this.explode(col, row);
      return;
    }
    const hand = monster.kind === "f" ? 3 : 1; // a quarter turn to the left or to the right
    const first = (monster.dir + hand) % 4;
    if (near[first] === ".") monster.dir = first;
    else if (near[monster.dir] !== ".") {
      monster.dir = (monster.dir + 4 - hand) % 4;
      return;
    }
    this.move(col, row, col + DX[monster.dir], row + DY[monster.dir]);
  }

  explode(col, row) {
    const waiting = [{ col, row }];
    while (waiting.length > 0) {
      const middle = waiting.shift();
      const kind = this.kindAt(middle.col, middle.row);
      if (kind !== "P" && kind !== "f" && kind !== "m") continue; // exploded already
      for (let r = middle.row - 1; r <= middle.row + 1; r++) {
        for (let c = middle.col - 1; c <= middle.col + 1; c++) {
          const thing = this.cave[r][c];
          const isMiddle = r === middle.row && c === middle.col;
          if (thing.kind === "#" || thing.kind === "c" || thing.kind === "E") continue;
          if (isMonster(thing) && !isMiddle) {
            // It explodes next, in the fire of this one as well.
            thing.ofMoth = thing.ofMoth || kind === "m";
            waiting.push({ col: c, row: r });
            continue;
          }
          if (thing.kind === "P") this.losePlayer();
          this.set(c, r, "+", { since: state.steps, ofMoth: kind === "m" || thing.ofMoth === true });
        }
      }
    }
  }

  losePlayer() {
    this.player = null;
    this.lostAt = state.steps;
    state.lives--;
  }

  growSlime() {
    const slime = this.find("s");
    if (slime.length === 0) return;
    const room = ({ col, row }) => {
      for (let dir = 0; dir < 4; dir++) {
        const kind = this.kindAt(col + DX[dir], row + DY[dir]);
        if (kind === "." || kind === ":") return { col: col + DX[dir], row: row + DY[dir] };
      }
      return null;
    };
    if (!slime.some(room)) {
      for (const { col, row } of slime) this.set(col, row, "*");
      return;
    }
    if (state.steps % 4 !== 0) return;
    let turn = (state.steps / 4) % slime.length;
    while (!room(slime[turn])) turn = (turn + 1) % slime.length;
    const fresh = room(slime[turn]);
    this.set(fresh.col, fresh.row, "s");
    if (slime.length + 1 >= 30) {
      for (const { col, row } of this.find("s")) this.set(col, row, "o");
    }
  }

  moveView() {
    if (!this.player) return;
    const { col, row } = this.player;
    this.viewCol = limit(limit(this.viewCol, col - 10, col - 5), 0, COLS - VIEW_COLS);
    this.viewRow = limit(limit(this.viewRow, row - 5, row - 2), 0, ROWS - VIEW_ROWS);
  }

  publish() {
    state.player = this.player ? this.player.col + "," + this.player.row : "";
    state.view = [this.viewCol, this.viewRow];
    state.cave = this.cave.map((row) => row.map((thing) => thing.kind).join(""));

    this.squares.forEach((square, i) => {
      const kind = this.kindAt(this.viewCol + (i % VIEW_COLS), this.viewRow + Math.floor(i / VIEW_COLS));
      const look = LOOKS[kind];
      square.setVisible(look !== undefined);
      if (!look) return;
      const [width, height, color] = look;
      square.setDisplaySize(width, height).setFillStyle(color);
    });
    this.status.setText(`GEMS ${state.gems}/12  TIME ${state.time}  SCORE ${state.score}  LIVES ${state.lives}`);
  }

  update() {
    const bPressed = this.keys.b.isDown && !this.bWasDown;
    this.bWasDown = this.keys.b.isDown;
    if (state.over || state.won) {
      if (!bPressed) return;
      this.newGame();
    } else {
      this.ticks++;
      if (this.ticks % 8 !== 0) return;
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
