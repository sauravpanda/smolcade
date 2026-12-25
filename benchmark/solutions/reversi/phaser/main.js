const LEFT = 76, TOP = 6, SIZE = 28, N = 6;
const COLOURS = { B: 0xff9f1c, W: 0xffffff };

const inside = (col, row) => col >= 0 && col < N && row >= 0 && row < N;
const enemyOf = side => (side === "B" ? "W" : "B");

// Indexes (from 0) of the discs that a move would catch.
function catches(board, side, index) {
  if (board[index] !== "") return [];
  const enemy = enemyOf(side), result = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const run = [];
      let col = index % N + dx, row = Math.floor(index / N) + dy;
      while (inside(col, row) && board[row * N + col] === enemy) {
        run.push(row * N + col);
        col += dx;
        row += dy;
      }
      if (inside(col, row) && board[row * N + col] === side) result.push(...run);
    }
  }
  return result;
}

const allMoves = (board, side) =>
  board.map((_, index) => ({ index, gain: catches(board, side, index).length })).filter(m => m.gain > 0);

function computerMove(board) {
  const moves = allMoves(board, "W");
  const corner = moves.find(m => [0, 5, 30, 35].includes(m.index));
  if (corner) return corner.index;
  const top = Math.max(...moves.map(m => m.gain));
  return moves.filter(m => m.gain === top).pop().index;
}

class Main extends Phaser.Scene {
  create() {
    this.keyA = this.input.keyboard.addKey("SPACE");
    this.touch = null;
    this.input.on(Phaser.Input.Events.POINTER_DOWN, p => { this.touch ??= { x: p.x, y: p.y }; });

    this.discs = [];
    for (let i = 0; i < N * N; i++) {
      const col = i % N, row = Math.floor(i / N);
      const x = LEFT + (col + 0.5) * SIZE, y = TOP + (row + 0.5) * SIZE;
      this.add.rectangle(x, y, SIZE, SIZE, (col + row) % 2 ? 0x2f8f5b : 0x267a4c);
      this.discs.push(this.add.circle(x, y, 10, COLOURS.W).setDepth(1));
    }
    this.blackText = this.add.text(38, 90, "", { fontSize: "16px", color: "#ff9f1c" }).setOrigin(0.5);
    this.whiteText = this.add.text(282, 90, "", { fontSize: "16px", color: "#ffffff" }).setOrigin(0.5);

    this.games = 0;
    this.startGame();
    this.refresh();
  }

  startGame() {
    state.board = Array(N * N).fill("");
    for (const n of [15, 22]) state.board[n - 1] = "W";
    for (const n of [16, 21]) state.board[n - 1] = "B";
    state.passes = 0;
    state.winner = "";
    this.setTurn(this.games % 2 === 0 ? "B" : "W");
    this.games++;
  }

  setTurn(side) {
    state.turn = side;
    this.waited = 0;
  }

  move(side, index) {
    const flipped = catches(state.board, side, index);
    if (!flipped.length) return;
    for (const i of [index, ...flipped]) state.board[i] = side;

    const enemy = enemyOf(side);
    if (allMoves(state.board, enemy).length) this.setTurn(enemy);
    else if (allMoves(state.board, side).length) {
      state.passes++;
      this.setTurn(side);
    } else {
      const lead = this.total("B") - this.total("W");
      state.winner = lead > 0 ? "B" : lead < 0 ? "W" : "draw";
    }
  }

  total(side) {
    return state.board.filter(v => v === side).length;
  }

  refresh() {
    state.black = this.total("B");
    state.white = this.total("W");
    this.discs.forEach((disc, i) => {
      const side = state.board[i];
      disc.setVisible(side !== "");
      if (side) disc.setFillStyle(COLOURS[side]);
    });
    this.blackText.setText(String(state.black));
    this.whiteText.setText(String(state.white));
  }

  update() {
    const touch = this.touch;
    this.touch = null;
    const restarted = Phaser.Input.Keyboard.JustDown(this.keyA);
    if (restarted) this.startGame();

    if (!state.winner) {
      if (state.turn === "W") {
        if (!restarted && ++this.waited === 30) this.move("W", computerMove(state.board));
      } else if (touch) {
        const col = Math.floor((touch.x - LEFT) / SIZE), row = Math.floor((touch.y - TOP) / SIZE);
        if (inside(col, row)) this.move("B", row * N + col);
      }
    }
    this.refresh();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
