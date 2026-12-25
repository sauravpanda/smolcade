class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.bricks = [40, 56].flatMap((y) => [32, 96, 160, 224, 288].map((x) => this.add.rectangle(x, y, 56, 10, 0xf72585)));
    this.paddle = this.add.rectangle(160, 170, 48, 6, 0x4cc9f0);
    this.ball = this.add.rectangle(160, 140, 6, 6, 0xffffff);
    this.label = this.add.text(4, 2, "3", { fontSize: "12px" });
    this.restart();
    this.report();
  }

  restart() {
    this.paddle.x = 160;
    this.bricks.forEach((brick) => brick.setVisible(true));
    Object.assign(state, { bricks: 10, lives: 3, over: false, won: false });
    this.serve();
  }

  serve() {
    this.ball.setPosition(160, 140);
    this.vx = 2;
    this.vy = -2;
  }

  report() {
    state.paddle_x = this.paddle.x;
    state.ball_x = this.ball.x;
    state.ball_y = this.ball.y;
    this.label.setText(state.lives);
  }

  touches(other) {
    return Phaser.Geom.Intersects.RectangleToRectangle(this.ball.getBounds(), other.getBounds());
  }

  update() {
    const { keys, paddle, ball } = this;
    if (state.over || state.won) {
      if (Phaser.Input.Keyboard.JustDown(keys.a)) this.restart();
      return this.report();
    }
    if (keys.left.isDown) paddle.x = Math.max(24, paddle.x - 4);
    if (keys.right.isDown) paddle.x = Math.min(296, paddle.x + 4);

    ball.x += this.vx;
    ball.y += this.vy;
    if (ball.x <= 3) this.vx = Math.abs(this.vx);
    if (ball.x >= 317) this.vx = -Math.abs(this.vx);
    if (ball.y <= 3) this.vy = 2;
    if (this.vy > 0 && this.touches(paddle)) {
      this.vy = -2;
      this.vx = (ball.x - paddle.x) / 8;
    }
    const brick = this.bricks.find((b) => b.visible && this.touches(b));
    if (brick) {
      brick.setVisible(false);
      state.bricks--;
      state.won = state.bricks === 0;
      this.vy = -this.vy;
    }
    if (ball.y >= 183) {
      state.lives--;
      state.over = state.lives === 0;
      if (!state.over) this.serve();
    }
    this.report();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
