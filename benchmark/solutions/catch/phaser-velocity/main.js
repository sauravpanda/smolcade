// Arcade Physics moves everything here.
class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ left: "LEFT", right: "RIGHT", a: "SPACE" });
    this.paddle = this.physics.add.existing(this.add.rectangle(160, 170, 40, 8, 0x4cc9f0));
    this.paddle.body.setCollideWorldBounds(true);
    this.ball = this.physics.add.existing(this.add.rectangle(160, 10, 8, 8, 0xffffff));
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.physics.add.overlap(this.paddle, this.ball, () => {
      state.score++;
      this.drop();
    });
    this.restart();
    this.report();
  }

  restart() {
    this.paddle.body.reset(160, 170);
    Object.assign(state, { score: 0, lives: 3, over: false });
    this.drop();
  }

  drop() {
    this.ball.body.reset(Phaser.Math.Between(4, 316), 10);
    this.ball.body.setVelocityY(120);
  }

  report() {
    state.paddle_x = this.paddle.x;
    state.ball_x = this.ball.x;
    state.ball_y = this.ball.y;
    this.label.setText(state.score);
  }

  update() {
    const { keys, paddle, ball } = this;
    const way = state.over ? 0 : keys.right.isDown - keys.left.isDown;
    paddle.body.setVelocityX(240 * way);
    if (state.over) {
      if (Phaser.Input.Keyboard.JustDown(keys.a)) this.restart();
    } else if (ball.y >= 184) {
      state.lives--;
      state.over = state.lives === 0;
      if (state.over) ball.body.stop();
      else this.drop();
    }
    this.report();
  }
}

new Phaser.Game({
  type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main,
  physics: { default: "arcade" },
});
