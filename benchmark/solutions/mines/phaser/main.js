const LEFT = 70, TOP = 30, SIZE = 20, COLS = 9, ROWS = 7, FLAGS = 10;
const LAYOUTS = [
  [".........", ".*....*..", ".......*.", "...*....*", "*......*.", ".....*...", "..*....*."],
  ["*...*....", "........*", "..*......", "......*..", ".*.......", "....**...", "*......*."],
].map(rows => rows.join(""));

const AROUND = Array.from({ length: COLS * ROWS }, (_, i) => {
  const near = [];
  for (let j = 0; j < COLS * ROWS; j++) {
    const dx = Math.abs(j % COLS - i % COLS), dy = Math.abs(Math.floor(j / COLS) - Math.floor(i / COLS));
    if (Math.max(dx, dy) === 1) near.push(j);
  }
  return near;
});
const isNumber = text => /^\d$/.test(text);

class Main extends Phaser.Scene {
  create() {
    this.keyA = this.input.keyboard.addKey("SPACE");
    this.keyB = this.input.keyboard.addKey("X");
    this.touch = null;
    this.input.on(Phaser.Input.Events.POINTER_DOWN, p => { this.touch ??= { x: p.x, y: p.y }; });

    this.views = AROUND.map((_, i) => {
      const x = LEFT + (i % COLS + 0.5) * SIZE, y = TOP + (Math.floor(i / COLS) + 0.5) * SIZE;
      this.add.rectangle(x, y, SIZE, SIZE, 0x2b3a4a);
      return {
        face: this.add.rectangle(x, y, SIZE - 2, SIZE - 2, 0x4d8fd6),
        flag: this.add.triangle(x, y, 0, 0, 10, 5, 0, 10, 0xffd23f),
        mine: this.add.circle(x, y, 6, 0xe5173f),
        label: this.add.text(x, y, "", { fontSize: "14px", color: "#ffffff" }).setOrigin(0.5),
      };
    });
    this.flagsText = this.add.text(160, 15, "", { fontSize: "14px", color: "#ffd23f" }).setOrigin(0.5);

    this.games = 0;
    this.startGame();
    this.refresh();
  }

  startGame() {
    const layout = LAYOUTS[this.games++ % 2];
    this.mines = new Set();
    [...layout].forEach((ch, i) => { if (ch === "*") this.mines.add(i); });
    this.untouched = true;
    state.cells = Array(COLS * ROWS).fill("");
    state.flag_mode = false;
    state.opens = 0;
    state.result = "";
    state.flags_left = FLAGS;
  }

  reveal(i) {
    if (state.cells[i] !== "") return;
    const number = AROUND[i].filter(j => this.mines.has(j)).length;
    state.cells[i] = String(number);
    if (number === 0) AROUND[i].forEach(j => this.reveal(j));
  }

  // One touch that opens these closed squares.
  openSquares(squares) {
    if (!squares.length) return;
    state.opens++;
    const hitMine = squares.some(i => this.mines.has(i));
    squares.filter(i => !this.mines.has(i)).forEach(i => this.reveal(i));
    if (hitMine) {
      state.result = "lost";
      for (const i of this.mines) if (state.cells[i] === "") state.cells[i] = "*";
    } else if (state.cells.filter(isNumber).length === COLS * ROWS - this.mines.size) {
      state.result = "won";
    }
  }

  touchOpen(i) {
    const cell = state.cells[i];
    if (cell === "f") return;
    if (cell === "") {
      if (this.untouched && this.mines.has(i)) {
        const target = state.cells.findIndex((_, j) => !this.mines.has(j)); // i still has its mine
        this.mines.add(target);
        this.mines.delete(i);
      }
      this.untouched = false;
      this.openSquares([i]);
      return;
    }
    const flags = AROUND[i].filter(j => state.cells[j] === "f").length;
    if (flags > 0 && flags === Number(cell)) this.openSquares(AROUND[i].filter(j => state.cells[j] === ""));
  }

  touchFlag(i) {
    if (state.cells[i] === "f") state.cells[i] = "";
    else if (state.cells[i] === "" && state.flags_left > 0) state.cells[i] = "f";
    state.flags_left = FLAGS - state.cells.filter(c => c === "f").length;
  }

  refresh() {
    this.views.forEach(({ face, flag, mine, label }, i) => {
      const cell = state.cells[i], open = isNumber(cell);
      face.setFillStyle(open ? 0x46525e : 0x4d8fd6);
      flag.setVisible(cell === "f");
      mine.setVisible(cell === "*");
      const text = open && cell !== "0" ? cell : "";
      label.setVisible(text !== "");
      if (label.text !== text) label.setText(text);
    });
    this.flagsText.setText(String(state.flags_left));
  }

  update() {
    const touch = this.touch;
    this.touch = null;
    const pressedA = Phaser.Input.Keyboard.JustDown(this.keyA);
    const pressedB = Phaser.Input.Keyboard.JustDown(this.keyB);
    if (pressedA) this.startGame();
    if (!state.result) {
      if (pressedB) state.flag_mode = !state.flag_mode;
      if (touch) {
        const col = Math.floor((touch.x - LEFT) / SIZE), row = Math.floor((touch.y - TOP) / SIZE);
        if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
          const i = row * COLS + col;
          if (state.flag_mode) this.touchFlag(i);
          else this.touchOpen(i);
        }
      }
    }
    this.refresh();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
