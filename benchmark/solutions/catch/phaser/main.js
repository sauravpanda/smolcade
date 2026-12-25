class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.paddle = this.add.rectangle(160, 170, 40, 8, 0x4cc9f0);
    this.ball = this.add.rectangle(160, 10, 8, 8, 0xffffff);
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.restart();
    this.report();
  }

  restart() {
    this.paddle.x = 160;
    Object.assign(state, { score: 0, lives: 3, over: false });
    this.drop();
  }

  drop() {
    this.ball.setPosition(Phaser.Math.Between(4, 316), 10);
  }

  report() {
    state.paddle_x = this.paddle.x;
    state.ball_x = this.ball.x;
    state.ball_y = this.ball.y;
    this.label.setText(state.score);
  }

  update() {
    if (state.over) {
      if (Phaser.Input.Keyboard.JustDown(this.keys.a)) this.restart();
      return this.report();
    }
    if (this.keys.left.isDown) this.paddle.x = Math.max(20, this.paddle.x - 4);
    if (this.keys.right.isDown) this.paddle.x = Math.min(300, this.paddle.x + 4);
    this.ball.y += 2;
    if (Phaser.Geom.Intersects.RectangleToRectangle(this.ball.getBounds(), this.paddle.getBounds())) {
      state.score++;
      this.drop();
    } else if (this.ball.y >= 184) {
      state.lives--;
      state.over = state.lives === 0;
      if (!state.over) this.drop();
    }
    this.report();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
