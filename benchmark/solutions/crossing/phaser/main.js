const SPEEDS = [1, -1.5, 2, -2.5];

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.cars = [142, 122, 82, 62].map((y) => this.add.rectangle(0, y, 32, 16, 0xf72585).setOrigin(0));
    this.player = this.add.rectangle(152, 162, 16, 16, 0x4cc9f0).setOrigin(0);
    this.label = this.add.text(4, 2, "0", { fontSize: "12px" });
    this.restart();
    this.report();
  }

  home() {
    this.player.setPosition(152, 162);
  }

  restart() {
    this.home();
    this.cars.forEach((car, i) => (car.x = SPEEDS[i] > 0 ? 0 : 288));
    Object.assign(state, { score: 0, lives: 3, over: false });
  }

  report() {
    state.player_x = this.player.x;
    state.player_y = this.player.y;
    state.cars_x = this.cars.map((car) => car.x);
    this.label.setText(state.score);
  }

  hop(dx, dy) {
    const x = this.player.x + dx, y = this.player.y + dy;
    if (x >= 0 && x <= 304 && y >= 0 && y <= 164) this.player.setPosition(x, y);
  }

  update() {
    const { keys, player } = this;
    const pressed = Phaser.Input.Keyboard.JustDown;
    if (state.over) {
      if (pressed(keys.a)) this.restart();
      return this.report();
    }
    if (pressed(keys.up)) this.hop(0, -20);
    if (pressed(keys.down)) this.hop(0, 20);
    if (pressed(keys.left)) this.hop(-20, 0);
    if (pressed(keys.right)) this.hop(20, 0);
    if (player.y <= 2) {
      state.score++;
      this.home();
    }
    this.cars.forEach((car, i) => {
      if (state.over) return;
      car.x += SPEEDS[i];
      if (car.x >= 320 && SPEEDS[i] > 0) car.x = -32;
      if (car.x <= -32 && SPEEDS[i] < 0) car.x = 320;
      if (car.y < player.y + 16 && player.y < car.y + 16 && car.x < player.x + 16 && player.x < car.x + 32) {
        state.lives--;
        state.over = state.lives === 0;
        if (!state.over) this.home();
      }
    });
    this.report();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
