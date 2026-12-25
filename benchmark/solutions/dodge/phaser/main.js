class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.player = this.add.rectangle(154, 84, 12, 12, 0x4cc9f0).setOrigin(0);
    this.blocks = [30, 80, 140].map((y) => this.add.rectangle(0, y, 16, 16, 0xf72585).setOrigin(0));
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.restart();
    this.report();
  }

  restart() {
    this.player.setPosition(154, 84);
    this.blocks.forEach((block) => (block.x = 0));
    this.speeds = [1, 1.5, 2];
    this.ticks = 0;
    state.over = false;
  }

  report() {
    state.player_x = this.player.x;
    state.player_y = this.player.y;
    state.blocks_x = this.blocks.map((block) => block.x);
    state.seconds = Math.floor(this.ticks / 60);
    this.label.setText(state.seconds);
  }

  update() {
    const { keys, player } = this;
    if (state.over) {
      if (Phaser.Input.Keyboard.JustDown(keys.a)) this.restart();
      return this.report();
    }
    this.ticks++;
    player.x = Phaser.Math.Clamp(player.x + 2 * (keys.right.isDown - keys.left.isDown), 0, 308);
    player.y = Phaser.Math.Clamp(player.y + 2 * (keys.down.isDown - keys.up.isDown), 0, 168);
    this.blocks.forEach((block, i) => {
      block.x = Phaser.Math.Clamp(block.x + this.speeds[i], 0, 304);
      if (block.x === 0 || block.x === 304) this.speeds[i] *= -1;
      const dx = Math.abs(block.x + 8 - player.x - 6), dy = Math.abs(block.y + 8 - player.y - 6);
      if (dx < 14 && dy < 14) state.over = true;
    });
    this.report();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
