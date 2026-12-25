const N = 6, X0 = 76, Y0 = 6, S = 28;
const isDark = (i) => (Math.floor(i / N) + (i % N)) % 2 === 1;
const owner = (piece) => piece.toLowerCase();
const other = (player) => (player === "w" ? "b" : "w");

// All moves of one player as { from, to, over }, squares counted from 0. `over` is -1 for a step.
function legalMoves(board, player) {
  const steps = [], jumps = [];
  board.forEach((piece, from) => {
    if (!piece || owner(piece) !== player) return;
    const row = Math.floor(from / N), col = from % N;
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      if (piece === "w" && dr > 0) continue;
      if (piece === "b" && dr < 0) continue;
      const cell = (k) => {
        const r = row + dr * k, c = col + dc * k;
        return r >= 0 && r < N && c >= 0 && c < N ? r * N + c : -1;
      };
      const one = cell(1), two = cell(2);
      if (one < 0) continue;
      if (board[one] === "") steps.push({ from, to: one, over: -1 });
      else if (owner(board[one]) !== player && two >= 0 && board[two] === "") jumps.push({ from, to: two, over: one });
    }
  });
  return jumps.length ? jumps : steps;
}

class Main extends Phaser.Scene {
  create() {
    this.pieces = {};
    this.kings = {};
    for (let i = 0; i < N * N; i++) {
      this.add.rectangle(this.cx(i), this.cy(i), S, S, isDark(i) ? 0x7a5230 : 0xe8d2a6);
    }
    this.ring = this.add.rectangle(0, 0, 24, 24, 0xffe14d).setVisible(false);
    for (let i = 0; i < N * N; i++) {
      if (!isDark(i)) continue;
      this.pieces[i] = this.add.circle(this.cx(i), this.cy(i), 10, 0xffffff);
      this.kings[i] = this.add.text(this.cx(i), this.cy(i), "K", { fontSize: "14px", fontStyle: "bold" }).setOrigin(0.5);
    }
    const style = { fontSize: "10px", color: "#ffffff" };
    this.turnText = this.add.text(6, 8, "", style);
    this.quietText = this.add.text(6, 24, "", style);
    this.winnerText = this.add.text(6, 40, "", { fontSize: "10px", color: "#ffe14d" });

    this.touches = [];
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p) => this.touches.push([p.x, p.y]));
    this.newGame();
    this.draw();
  }

  cx(i) { return X0 + (i % N) * S + S / 2; }
  cy(i) { return Y0 + Math.floor(i / N) * S + S / 2; }

  newGame() {
    state.board = Array.from({ length: N * N }, (_, i) => {
      if (!isDark(i)) return "";
      return i < 2 * N ? "b" : i >= 4 * N ? "w" : "";
    });
    state.turn = "w";
    state.selected = 0;
    state.quiet = 0;
    state.winner = "";
    this.chain = false;
  }

  update() {
    for (const [x, y] of this.touches.splice(0)) this.touch(x, y);
    this.draw();
  }

  touch(x, y) {
    if (state.winner) return this.newGame();
    const col = Math.floor((x - X0) / S), row = Math.floor((y - Y0) / S);
    const at = col >= 0 && col < N && row >= 0 && row < N ? row * N + col : -1;
    const moves = legalMoves(state.board, state.turn);
    const move = moves.find((m) => m.from === state.selected - 1 && m.to === at);
    if (move) this.move(move);
    else if (!this.chain) state.selected = moves.some((m) => m.from === at) ? at + 1 : 0;
  }

  move({ from, to, over }) {
    const piece = state.board[from];
    const last = piece === "w" ? 0 : piece === "b" ? N - 1 : -1;
    const crowned = Math.floor(to / N) === last;
    state.board[from] = "";
    state.board[to] = crowned ? piece.toUpperCase() : piece;
    if (over >= 0) {
      state.board[over] = "";
      state.quiet = 0;
      if (!crowned && legalMoves(state.board, state.turn).some((m) => m.from === to && m.over >= 0)) {
        this.chain = true;
        state.selected = to + 1;
        return;
      }
    } else state.quiet += 1;

    this.chain = false;
    state.selected = 0;
    const mover = state.turn;
    state.turn = other(mover);
    if (!legalMoves(state.board, state.turn).length) state.winner = mover;
    else if (state.quiet >= 16) state.winner = "draw";
  }

  draw() {
    for (const i in this.pieces) {
      const piece = state.board[i], white = owner(piece) === "w";
      this.pieces[i].setVisible(piece !== "").setFillStyle(white ? 0xffffff : 0xd02c3c);
      this.kings[i].setVisible(piece === "W" || piece === "B").setColor(white ? "#101820" : "#ffffff");
    }
    this.ring.setVisible(state.selected > 0);
    if (state.selected) this.ring.setPosition(this.cx(state.selected - 1), this.cy(state.selected - 1));
    this.turnText.setText("Turn " + state.turn).setVisible(!state.winner);
    this.quietText.setText("Quiet " + state.quiet);
    this.winnerText.setText(state.winner === "draw" ? "draw" : state.winner + " wins").setVisible(!!state.winner);
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
