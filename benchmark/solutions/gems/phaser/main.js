const SIZE = 6, CELL = 26, LEFT = 100, TOP = 16;
const FIRST_BOARD = ["123451", "341223", "552134", "214415", "435122", "122341"];
const SUPPLY = [3, 1, 4, 1, 5, 2, 2, 5, 3, 4, 4, 2, 1, 5, 3, 3, 2, 4, 5, 1, 2, 3, 5];
const COLOURS = [0, 0xe63946, 0x2a9df4, 0x43c059, 0xffd23f, 0xb15ce6];

let supplied = 0; // gems taken from SUPPLY in this game

function newGame() {
  supplied = 0;
  Object.assign(state, {
    board: [...FIRST_BOARD.join("")].map(Number),
    selected: 0, score: 0, moves_left: 12, rounds: 0, over: false,
  });
}

// Every line on the board, each as a list of indexes from 0.
function lines(board) {
  const found = [];
  const ways = [];
  for (let k = 0; k < SIZE; k++) {
    ways.push(Array.from({ length: SIZE }, (_, n) => k * SIZE + n));
    ways.push(Array.from({ length: SIZE }, (_, n) => n * SIZE + k));
  }
  for (const way of ways) {
    let run = [];
    for (const i of way) {
      if (run.length && board[run[0]] !== board[i]) {
        if (run.length >= 3) found.push(run);
        run = [];
      }
      run.push(i);
    }
    if (run.length >= 3) found.push(run);
  }
  return found;
}

function trySwap(p, q) {
  const board = state.board.slice();
  [board[p], board[q]] = [board[q], board[p]];
  let found = lines(board);
  if (!found.length) return;
  state.moves_left--;
  state.rounds = 0;
  while (found.length) {
    state.rounds++;
    const gone = new Set(found.flat());
    state.score += gone.size * 10 * state.rounds + 20 * found.filter(l => l.length >= 4).length;
    for (const i of gone) board[i] = 0;
    for (let c = 0; c < SIZE; c++) {
      // Let gems fall: look for the nearest gem above each empty square.
      for (let r = SIZE - 1; r >= 0; r--) {
        let above = r;
        while (above >= 0 && !board[above * SIZE + c]) above--;
        if (above >= 0 && above !== r) {
          board[r * SIZE + c] = board[above * SIZE + c];
          board[above * SIZE + c] = 0;
        }
      }
      for (let r = SIZE - 1; r >= 0; r--) {
        if (!board[r * SIZE + c]) board[r * SIZE + c] = SUPPLY[supplied++ % SUPPLY.length];
      }
    }
    found = lines(board);
  }
  state.board = board;
  if (state.moves_left === 0) state.over = true;
}

function touchAt(x, y) {
  if (state.over) return;
  if (x < LEFT || y < TOP || x >= LEFT + SIZE * CELL || y >= TOP + SIZE * CELL) return;
  const c = Math.floor((x - LEFT) / CELL), r = Math.floor((y - TOP) / CELL);
  const square = r * SIZE + c + 1, old = state.selected;
  if (!old) { state.selected = square; return; }
  if (old === square) { state.selected = 0; return; }
  const distance = Math.abs((old - 1) % SIZE - c) + Math.abs(Math.floor((old - 1) / SIZE) - r);
  if (distance !== 1) { state.selected = square; return; }
  state.selected = 0;
  trySwap(old - 1, square - 1);
}

class Main extends Phaser.Scene {
  create() {
    this.a = this.input.keyboard.addKey("SPACE");
    this.wasDown = false;
    this.mark = this.add.rectangle(0, 0, CELL, CELL, 0xffffff).setOrigin(0).setVisible(false);
    this.gems = Array.from({ length: SIZE * SIZE }, (_, i) =>
      this.add.rectangle(LEFT + (i % SIZE) * CELL + 13, TOP + Math.floor(i / SIZE) * CELL + 13, 20, 20, 0xffffff));
    const style = { fontSize: "12px", color: "#ffffff" };
    this.scoreText = this.add.text(6, 40, "", style);
    this.movesText = this.add.text(6, 64, "", style);
    newGame();
    this.draw();
  }
  update() {
    if (Phaser.Input.Keyboard.JustDown(this.a)) newGame();
    const p = this.input.activePointer;
    if (p.isDown && !this.wasDown) touchAt(p.x, p.y);
    this.wasDown = p.isDown;
    this.draw();
  }
  draw() {
    this.gems.forEach((g, i) => g.setFillStyle(COLOURS[state.board[i]]));
    const s = state.selected;
    this.mark.setVisible(s > 0);
    if (s) this.mark.setPosition(LEFT + ((s - 1) % SIZE) * CELL, TOP + Math.floor((s - 1) / SIZE) * CELL);
    this.scoreText.setText("Score " + state.score);
    this.movesText.setText("Moves " + state.moves_left);
  }
}
new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
