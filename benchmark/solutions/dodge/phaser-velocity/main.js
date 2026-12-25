// Arcade Physics moves everything here.
class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE" });
    this.player = this.physics.add.existing(this.add.rectangle(160, 90, 12, 12, 0x4cc9f0));
    this.player.body.setCollideWorldBounds(true);
    this.blocks = [38, 88, 148].map((y) => {
      const block = this.physics.add.existing(this.add.rectangle(8, y, 16, 16, 0xf72585));
      block.body.setCollideWorldBounds(true).setBounce(1, 1);
      return block;
    });
    this.physics.add.overlap(this.player, this.blocks, () => (state.over = true));
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.restart();
    this.report();
  }

  restart() {
    this.player.body.reset(160, 90);
    this.blocks.forEach((block, i) => {
      block.body.reset(8, block.y);
      block.body.setVelocityX([60, 90, 120][i]);
    });
    this.elapsed = 0;
    state.over = false;
  }

  report() {
    state.player_x = this.player.x - 6;
    state.player_y = this.player.y - 6;
    state.blocks_x = this.blocks.map((block) => block.x - 8);
    state.seconds = Math.floor(this.elapsed / 1000);
    this.label.setText(state.seconds);
  }

  update(time, delta) {
    const { keys, player } = this;
    if (state.over) {
      player.body.stop();
      this.blocks.forEach((block) => block.body.stop());
      if (Phaser.Input.Keyboard.JustDown(keys.a)) this.restart();
    } else {
      this.elapsed += delta;
      player.body.setVelocity(120 * (keys.right.isDown - keys.left.isDown), 120 * (keys.down.isDown - keys.up.isDown));
    }
    this.report();
  }
}

new Phaser.Game({
  type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main,
  physics: { default: "arcade" },
});
