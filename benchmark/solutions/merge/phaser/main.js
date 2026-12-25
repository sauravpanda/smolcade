const STONE = -1;
const FILL = {
  2: 0xeee4da, 4: 0xf2d8a0, 8: 0xf2b179, 16: 0xf59563, 32: 0xf67c5f, 64: 0xff6a4a,
  128: 0xedcf72, 256: 0xedcc61, 512: 0x9be07a, 1024: 0x6ad1c0,
};

// For each direction: four lines of square indexes, starting at the side the tiles move to.
const n4 = [0, 1, 2, 3];
const LINES = {
  up: n4.map((c) => n4.map((r) => r * 4 + c)),
  down: n4.map((c) => n4.map((r) => (3 - r) * 4 + c)),
  left: n4.map((r) => n4.map((c) => r * 4 + c)),
  right: n4.map((r) => n4.map((c) => r * 4 + 3 - c)),
};

function pack(tiles) {
  const out = [];
  let points = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === tiles[i + 1]) {
      out.push(tiles[i] * 2);
      points += tiles[i] * 2;
      i++;
    } else out.push(tiles[i]);
  }
  return { out, points };
}

function slide(board, dir) {
  const next = board.map((v) => (v === STONE ? STONE : 0));
  let points = 0;
  for (const line of LINES[dir]) {
    // The stone cuts a line into parts that do not affect each other.
    const cut = line.findIndex((i) => board[i] === STONE);
    const parts = cut < 0 ? [line] : [line.slice(0, cut), line.slice(cut + 1)];
    for (const part of parts) {
      const res = pack(part.map((i) => board[i]).filter((v) => v > 0));
      res.out.forEach((v, k) => { next[part[k]] = v; });
      points += res.points;
    }
  }
  return { next, points, changed: next.some((v, i) => v !== board[i]) };
}

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.squares = [];
    this.labels = [];
    for (let i = 0; i < 16; i++) {
      const x = 100 + (i % 4) * 40;
      const y = 36 + Math.floor(i / 4) * 40;
      this.squares.push(this.add.rectangle(x, y, 38, 38, 0x4a5a6a));
      this.labels.push(this.add.text(x, y, "", { fontSize: "14px", color: "#101820" }).setOrigin(0.5));
    }
    this.scoreText = this.add.text(8, 16, "0", { fontSize: "14px", color: "#ffffff" });
    this.movesText = this.add.text(246, 16, "", { fontSize: "10px", color: "#ffffff" });
    this.undosText = this.add.text(246, 32, "", { fontSize: "10px", color: "#ffffff" });
    this.overText = this.add.text(246, 48, "Over", { fontSize: "10px", color: "#ff6b6b" }).setVisible(false);
    this.newGame();
    this.refresh();
  }

  newGame() {
    state.board = Array(16).fill(0);
    state.board[7 - 1] = STONE;
    state.board[6 - 1] = 2;
    state.board[11 - 1] = 2;
    state.score = 0;
    state.moves = 0;
    this.past = [];
  }

  play(dir) {
    const { next, points, changed } = slide(state.board, dir);
    if (!changed) return;
    this.past.push({ board: state.board, score: state.score, moves: state.moves });
    this.past = this.past.slice(-3);
    state.score += points;
    state.moves += 1;
    const empty = [...next.keys()].filter((i) => next[i] === 0);
    next[empty[(state.moves * 7) % empty.length]] = state.moves % 5 === 0 ? 4 : 2;
    state.board = next;
  }

  update() {
    const pressed = (name) => Phaser.Input.Keyboard.JustDown(this.keys[name]);
    if (pressed("a")) this.newGame();
    if (pressed("b") && this.past.length) Object.assign(state, this.past.pop());
    for (const dir of ["up", "down", "left", "right"]) if (pressed(dir)) this.play(dir);
    this.refresh();
  }

  refresh() {
    state.undos = this.past.length;
    state.over = !Object.keys(LINES).some((dir) => slide(state.board, dir).changed);
    state.board.forEach((v, i) => {
      this.squares[i].setFillStyle(v === STONE ? 0xb03a8c : v === 0 ? 0x4a5a6a : FILL[v] || 0xc9a0ff);
      this.labels[i].setText(v > 0 ? String(v) : "").setVisible(v > 0);
      if (v > 0) this.labels[i].setFontSize(v > 999 ? 12 : 14);
    });
    this.scoreText.setText(String(state.score));
    this.movesText.setText("Moves " + state.moves);
    this.undosText.setText("Undos " + state.undos);
    this.overText.setVisible(state.over);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
