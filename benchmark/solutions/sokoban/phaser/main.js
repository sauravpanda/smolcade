const LEVEL = [
  "##########",
  "#........#",
  "#..B..T..#",
  "#P...#...#",
  "#..B..T..#",
  "#........#",
  "##########",
];
const at = (c, r) => LEVEL[r][c];

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    LEVEL.forEach((row, r) => [...row].forEach((square, c) => {
      if (square === "#") this.square(c, r, 20, 0x5c677d);
      if (square === "T") this.square(c, r, 10, 0x7bd389);
    }));
    this.boxes = [this.square(3, 2, 16, 0xd4a373), this.square(3, 4, 16, 0xd4a373)];
    this.player = this.square(1, 3, 14, 0x4cc9f0);
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.restart();
    this.draw();
  }

  square(c, r, size, color) {
    return this.add.rectangle(70 + 20 * c, 30 + 20 * r, size, size, color);
  }

  restart() {
    Object.assign(state, { player: [1, 3], boxes: [[3, 2], [3, 4]], moves: 0, won: false });
  }

  move(dc, dr) {
    if (state.won) return;
    const [c, r] = [state.player[0] + dc, state.player[1] + dr];
    if (at(c, r) === "#") return;
    const boxAt = (x, y) => state.boxes.find((box) => box[0] === x && box[1] === y);
    const box = boxAt(c, r);
    if (box) {
      if (at(c + dc, r + dr) === "#" || boxAt(c + dc, r + dr)) return;
      box[0] += dc;
      box[1] += dr;
    }
    state.player = [c, r];
    state.moves++;
    state.won = state.boxes.every(([x, y]) => at(x, y) === "T");
  }

  draw() {
    const put = (object, [c, r]) => object.setPosition(70 + 20 * c, 30 + 20 * r);
    put(this.player, state.player);
    this.boxes.forEach((box, i) => put(box, state.boxes[i]));
    this.label.setText(state.moves);
  }

  update() {
    const pressed = (name) => Phaser.Input.Keyboard.JustDown(this.keys[name]);
    if (pressed("b")) this.restart();
    if (pressed("up")) this.move(0, -1);
    if (pressed("down")) this.move(0, 1);
    if (pressed("left")) this.move(-1, 0);
    if (pressed("right")) this.move(1, 0);
    this.draw();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
