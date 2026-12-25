const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

class Main extends Phaser.Scene {
  create() {
    this.marks = [];
    for (let i = 0; i < 9; i++) {
      const x = 110 + 50 * (i % 3), y = 40 + 50 * Math.floor(i / 3);
      this.add.rectangle(x, y, 48, 48, 0x33415c);
      this.marks.push(this.add.text(x, y, "", { fontSize: "36px" }).setOrigin(0.5));
    }
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer) => this.touch(pointer.x, pointer.y));
    this.restart();
  }

  restart() {
    Object.assign(state, { board: Array(9).fill(""), turn: "X", winner: "" });
  }

  touch(x, y) {
    if (state.winner) return this.restart();
    const c = Math.floor((x - 85) / 50), r = Math.floor((y - 15) / 50);
    const i = r * 3 + c;
    if (c < 0 || c > 2 || r < 0 || r > 2 || state.board[i]) return;
    state.board[i] = state.turn;
    state.turn = state.turn === "X" ? "O" : "X";
    const line = LINES.find(([a, b, c]) => state.board[a] && state.board[a] === state.board[b] && state.board[b] === state.board[c]);
    if (line) state.winner = state.board[line[0]];
    else if (state.board.every(Boolean)) state.winner = "draw";
  }

  update() {
    this.marks.forEach((mark, i) => mark.setText(state.board[i]));
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
