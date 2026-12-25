const x = (n) => 80 + 80 * ((n - 1) % 3);
const y = (n) => 40 + 50 * Math.floor((n - 1) / 3);

class Main extends Phaser.Scene {
  create() {
    this.a = this.input.keyboard.addKey("SPACE");
    for (let n = 1; n <= 9; n++) this.add.rectangle(x(n), y(n), 34, 34, 0x5c677d);
    this.mole = this.add.rectangle(0, 0, 26, 26, 0xd4a373);
    this.score = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.clock = this.add.text(316, 2, "20", { fontSize: "12px" }).setOrigin(1, 0);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer) => this.touch(pointer));
    this.restart();
    this.draw();
  }

  restart() {
    Object.assign(state, { mole: Phaser.Math.Between(1, 9), score: 0, misses: 0, over: false });
    this.stay = 60;
    this.left = 1200;
  }

  move() {
    const next = Phaser.Math.Between(1, 8);
    state.mole = next >= state.mole ? next + 1 : next;
    this.stay = 60;
  }

  touch(pointer) {
    if (state.over) return;
    if (Math.abs(pointer.x - x(state.mole)) <= 13 && Math.abs(pointer.y - y(state.mole)) <= 13) {
      state.score++;
      this.move();
    } else {
      state.misses++;
    }
  }

  draw() {
    this.mole.setPosition(x(state.mole), y(state.mole));
    state.seconds_left = Math.ceil(this.left / 60);
    this.score.setText(state.score);
    this.clock.setText(state.seconds_left);
  }

  update() {
    if (state.over) {
      if (Phaser.Input.Keyboard.JustDown(this.a)) this.restart();
    } else {
      if (--this.stay === 0) this.move();
      state.over = --this.left === 0;
    }
    this.draw();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
