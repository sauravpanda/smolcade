const box = (x, y, w, h) => ({ x, y, w, h });
const touch = (p, q) => Math.abs(p.x - q.x) * 2 < p.w + q.w && Math.abs(p.y - q.y) * 2 < p.h + q.h;

const GROUNDS = [box(60, 170, 120, 20), box(255, 170, 130, 20)];
const PLATFORMS = [box(90, 123, 40, 6), box(275, 83, 50, 6), box(160, 48, 40, 6), box(40, 63, 40, 6)];
const COINS = [[90, 110], [275, 70], [160, 35], [40, 50], [285, 150]].map(([x, y]) => box(x, y, 8, 8));
const SPIKES = box(240, 156, 20, 8);
const DOOR = box(312, 150, 12, 20);

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ left: "LEFT", right: "RIGHT", a: "SPACE" });
    const draw = (b, color) => this.add.rectangle(b.x, b.y, b.w, b.h, color);
    GROUNDS.forEach((b) => draw(b, 0x5c8a4a));
    PLATFORMS.forEach((b) => draw(b, 0xb08968));
    this.mover = box(140, 103, 30, 6);
    this.moverView = draw(this.mover, 0x4cc9f0);
    this.coinViews = COINS.map((b) => draw(b, 0xffd60a));
    draw(SPIKES, 0xff4d4d);
    draw(DOOR, 0xc77dff);
    this.player = box(20, 154, 10, 12);
    this.playerView = draw(this.player, 0xffffff);
    this.livesText = this.add.text(4, 4, "", { fontSize: "10px", color: "#ffffff" });
    this.aWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.now = 0;
    this.mover.x = 140;
    this.moverSpeed = 1;
    this.coins = [false, false, false, false, false];
    Object.assign(state, { lives: 3, over: false, won: false });
    this.respawn();
  }

  respawn() {
    this.player.x = 20;
    this.player.y = 154;
    this.fall = 0; // speed, downwards
    this.ground = GROUNDS[0]; // what the player stands on, or null
    this.stoodAt = this.now; // last tick on the ground, or null after a jump
    this.pressedAt = null; // tick of a press that is not used up, or null
  }

  tick(pressed) {
    const p = this.player;
    const keys = this.keys;
    const now = ++this.now;
    const recent = (when) => when !== null && now - when <= 6;

    // 1. Moving platform
    this.mover.x += this.moverSpeed;
    if (this.ground === this.mover) p.x += this.moverSpeed;
    if (this.mover.x === 200 || this.mover.x === 140) this.moverSpeed *= -1;

    // 2. Walking
    if (keys.left.isDown !== keys.right.isDown) p.x += keys.left.isDown ? -2 : 2;
    p.x = Phaser.Math.Clamp(p.x, 5, 315);

    // 3. Jump
    if (pressed) this.pressedAt = now;
    if (recent(this.pressedAt) && recent(this.stoodAt)) {
      this.fall = -5;
      this.pressedAt = null;
      this.stoodAt = null;
    }

    // 4. Low jump
    if (!keys.a.isDown) this.fall = Math.max(this.fall, -2);

    // 5. Falling
    this.fall = Math.min(5, this.fall + 0.25);
    const before = p.y + p.h / 2;
    p.y += this.fall;
    const after = p.y + p.h / 2;

    // 6. Landing
    this.ground = null;
    if (this.fall > 0) {
      const crossed = [...GROUNDS, ...PLATFORMS, this.mover].find((s) => {
        const top = s.y - s.h / 2;
        return before <= top && after > top && Math.abs(s.x - p.x) * 2 < s.w + p.w;
      });
      if (crossed) {
        p.y = crossed.y - crossed.h / 2 - p.h / 2;
        this.fall = 0;
        this.ground = crossed;
        this.stoodAt = now;
      }
    }

    // 7. Coins
    COINS.forEach((coin, i) => {
      if (touch(p, coin)) this.coins[i] = true;
    });

    // 8. Spikes and the bottom of the screen
    if (touch(p, SPIKES) || p.y > 200) {
      state.lives--;
      this.respawn();
      if (state.lives === 0) state.over = true;
    }

    // 9. Door
    if (touch(p, DOOR) && this.coins.every(Boolean)) state.won = true;
  }

  publish() {
    state.x = this.player.x;
    state.y = this.player.y;
    state.platform_x = this.mover.x;
    state.coins = [...this.coins];
    this.playerView.setPosition(state.x, state.y);
    this.moverView.x = this.mover.x;
    this.coinViews.forEach((view, i) => view.setVisible(!this.coins[i]));
    this.livesText.setText("LIVES " + state.lives);
  }

  update() {
    const pressed = this.keys.a.isDown && !this.aWasDown;
    this.aWasDown = this.keys.a.isDown;
    if (!state.over && !state.won) this.tick(pressed);
    else if (pressed) this.newGame();
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
