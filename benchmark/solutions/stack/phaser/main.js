const W = 8, H = 12, CELL = 14, LEFT = 104, TOP = 6;
const SEQUENCE = "TLSOIJZ";
const START = {
  T: [[3, 0], [2, 0], [4, 0], [3, 1]],
  L: [[3, 0], [2, 0], [4, 0], [2, 1]],
  S: [[3, 0], [4, 0], [2, 1], [3, 1]],
  O: [[3, 0], [4, 0], [3, 1], [4, 1]],
  I: [[3, 0], [2, 0], [4, 0], [5, 0]],
  J: [[3, 0], [2, 0], [4, 0], [4, 1]],
  Z: [[3, 0], [2, 0], [3, 1], [4, 1]],
};
const COLOR = { T: 0xc77dff, L: 0xff9f43, S: 0x5be36b, O: 0xffe14d, I: 0x4ce0f0, J: 0x6f9bff, Z: 0xff5d6c };

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ left: "LEFT", right: "RIGHT", up: "UP", down: "DOWN", a: "SPACE", b: "X" });
    this.add.rectangle(LEFT, TOP, W * CELL, H * CELL, 0x34465a).setOrigin(0);
    const box = () => this.add.rectangle(0, 0, CELL - 2, CELL - 2, 0xffffff).setVisible(false);
    this.cells = Array.from({ length: W * H }, box);
    this.falling = Array.from({ length: 4 }, box);
    this.scoreText = this.add.text(20, 10, "0", { fontSize: "16px", color: "#ffffff" });
    this.heldText = this.add.text(20, 40, "", { fontSize: "16px", color: "#ffffff" });
    this.begin();
    this.show();
  }

  begin() {
    this.grid = Array.from({ length: H }, () => Array(W).fill("."));
    this.taken = 0; // pieces taken from the sequence
    this.canHold = true;
    this.streak = false; // the piece fixed last removed rows
    Object.assign(state, { held: "", rows: 0, score: 0, over: false });
    this.spawn(this.draw());
  }

  draw() {
    return SEQUENCE[this.taken++ % SEQUENCE.length];
  }

  spawn(kind) {
    state.kind = kind;
    this.shape = START[kind];
    this.age = 0;
    if (!this.fits(this.shape)) state.over = true;
  }

  fits(shape) {
    return shape.every(([c, r]) => c >= 0 && c < W && r < H && (r < 0 || this.grid[r][c] === "."));
  }

  shift(dc, dr, shape = this.shape) {
    const to = shape.map(([c, r]) => [c + dc, r + dr]);
    if (!this.fits(to)) return false;
    this.shape = to;
    return true;
  }

  left() { this.shift(-1, 0); }
  right() { this.shift(1, 0); }

  up() {
    if (state.kind === "O") return;
    const [cx, cy] = this.shape[0];
    const turned = this.shape.map(([c, r]) => [cx - (r - cy), cy + (c - cx)]);
    for (const dc of [0, -1, 1]) if (this.shift(dc, 0, turned)) return;
  }

  down() {
    if (this.shift(0, 1)) this.age = 0;
    else this.land();
  }

  a() {
    while (this.shift(0, 1));
    this.land();
  }

  b() {
    if (!this.canHold) return;
    this.canHold = false;
    const back = state.held || this.draw();
    state.held = state.kind;
    this.spawn(back);
  }

  land() {
    for (const [c, r] of this.shape) if (r >= 0) this.grid[r][c] = state.kind;
    const left = this.grid.filter((row) => row.includes("."));
    const count = H - left.length;
    this.grid = [...Array.from({ length: count }, () => Array(W).fill(".")), ...left];
    if (count) {
      state.rows += count;
      state.score += [0, 1, 3, 5, 8][count] + (this.streak ? 2 : 0);
    }
    this.streak = count > 0;
    this.canHold = true;
    if (this.shape.some(([, r]) => r < 0)) state.over = true;
    else this.spawn(this.draw());
  }

  show() {
    state.well = this.grid.map((row) => row.join(""));
    state.piece = this.shape.map((s) => s.slice()).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    const put = (box, c, r, kind) =>
      box.setPosition(LEFT + (c + 0.5) * CELL, TOP + (r + 0.5) * CELL).setFillStyle(COLOR[kind]).setVisible(true);
    this.cells.forEach((box, i) => {
      const c = i % W, r = (i - c) / W, kind = this.grid[r][c];
      if (kind === ".") box.setVisible(false);
      else put(box, c, r, kind);
    });
    this.falling.forEach((box, i) => put(box, ...this.shape[i], state.kind));
    this.scoreText.setText(String(state.score));
    this.heldText.setText(state.held);
  }

  update() {
    // Read every key on every tick, so that no old press is left over.
    const pressed = Object.keys(this.keys).filter((name) => Phaser.Input.Keyboard.JustDown(this.keys[name]));
    if (state.over) {
      if (pressed.includes("a")) this.begin();
    } else {
      this.age++;
      for (const name of pressed) if (!state.over) this[name]();
      if (!state.over && this.age >= 60) this.down();
    }
    this.show();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
