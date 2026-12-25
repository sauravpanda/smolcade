const START = [[60, 40], [160, 40], [260, 40]];
const BINS = [[160, 140], [260, 140], [60, 140]];

class Main extends Phaser.Scene {
  create() {
    this.b = this.input.keyboard.addKey("X");
    [0x8a1d1d, 0x1d8a3a, 0x1d3a8a].forEach((color, i) => this.add.rectangle(...BINS[i], 40, 40, color));
    this.blocks = [0xff4d4d, 0x4dff88, 0x4d88ff].map((color, i) => this.add.rectangle(...START[i], 20, 20, color));
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.blocks.forEach((block, i) => {
      block.setInteractive();
      block.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        if (!state.held && !this.placed[i]) state.held = i + 1;
      });
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => state.held && this.drop(state.held - 1));
    this.restart();
    this.report();
  }

  restart() {
    this.placed = [false, false, false];
    this.blocks.forEach((block, i) => block.setPosition(...START[i]));
    Object.assign(state, { held: 0, sorted: 0, mistakes: 0, won: false });
  }

  drop(i) {
    const block = this.blocks[i], [x, y] = BINS[i];
    state.held = 0;
    if (Math.abs(block.x - x) <= 20 && Math.abs(block.y - y) <= 20) {
      block.setPosition(x, y);
      this.placed[i] = true;
      state.sorted++;
      state.won = state.sorted === 3;
    } else {
      block.setPosition(...START[i]);
      state.mistakes++;
    }
  }

  report() {
    state.blocks = this.blocks.map((block) => [block.x, block.y]);
    this.label.setText(state.mistakes);
  }

  update() {
    if (Phaser.Input.Keyboard.JustDown(this.b)) this.restart();
    const pointer = this.input.activePointer;
    if (state.held) this.blocks[state.held - 1].setPosition(pointer.x, pointer.y);
    this.report();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
