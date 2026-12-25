class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.top = this.add.rectangle(335, 0, 30, 10, 0x7bd389).setOrigin(0.5, 0);
    this.bottom = this.add.rectangle(335, 0, 30, 10, 0x7bd389).setOrigin(0.5, 0);
    this.bird = this.add.rectangle(60, 90, 10, 10, 0xffd166);
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.restart();
    this.report();
  }

  restart() {
    this.bird.y = 90;
    this.vy = 0;
    state.score = 0;
    state.over = false;
    this.newPipes();
  }

  newPipes() {
    state.gap_y = Phaser.Math.Between(55, 125);
    this.top.setPosition(335, 0).setSize(30, state.gap_y - 35);
    this.bottom.setPosition(335, state.gap_y + 35).setSize(30, 180 - state.gap_y - 35);
  }

  report() {
    state.bird_y = this.bird.y;
    state.pipe_x = this.top.x;
    this.label.setText(state.score);
  }

  update() {
    const flap = Phaser.Input.Keyboard.JustDown(this.keys.a);
    if (state.over) {
      if (flap) this.restart();
      return this.report();
    }
    this.vy = flap ? -2.4 : this.vy + 0.1;
    this.bird.y += this.vy;

    const before = this.top.x;
    if (before <= -15) {
      this.newPipes();
    } else {
      this.top.x = this.bottom.x = before - 1.5;
      if (before > 60 && this.top.x <= 60) state.score++;
    }
    const inPipes = Math.abs(this.top.x - 60) < 20;
    const inGap = Math.abs(this.bird.y - state.gap_y) <= 30;
    if ((inPipes && !inGap) || this.bird.y <= 5 || this.bird.y >= 175) state.over = true;
    this.report();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
