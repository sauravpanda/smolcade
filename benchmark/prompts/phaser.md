# Phaser {version}

A game is two files. The examples `main.js` and `tests.js` form one complete game. `Phaser` is already loaded as a global, so do not import it. There is no HTML file to write, and there are no image or sound files: draw with shapes and text.

## main.js: the game

```js
// Arrows drive the mower. `a` sows grass where the mower stands.
const SPEED = 2;
const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

class Lawn extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    Object.assign(state, { mowed: 0, grown: 0 });
    this.grass = this.add.group();
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 16; column++) this.grow(32 + column * 16, 36 + row * 16);
    }
    this.mower = this.add.rectangle(152, 90, 16, 16, 0xffb703).setOrigin(0).setDepth(1);
    this.score = this.add.text(160, 8, "0", { fontSize: "12px", color: "#ffffff" }).setOrigin(0.5, 0).setDepth(2);
  }

  grow(x, y) {
    state.grown++;
    this.grass.add(this.add.rectangle(x, y, 14, 14, 0x2a9d8f).setOrigin(0)); // without setOrigin, x and y are the centre
  }

  drive(dx, dy) {
    this.mower.x = Phaser.Math.Clamp(this.mower.x + dx, 0, this.scale.width - this.mower.width);
    this.mower.y = Phaser.Math.Clamp(this.mower.y + dy, 0, this.scale.height - this.mower.height);
  }

  update(time, delta) {
    if (this.keys.left.isDown) this.drive(-SPEED, 0);
    if (this.keys.right.isDown) this.drive(SPEED, 0);
    if (this.keys.up.isDown) this.drive(0, -SPEED);
    if (this.keys.down.isDown) this.drive(0, SPEED);
    for (const blade of [...this.grass.getChildren()]) {
      if (hit(blade, this.mower)) {
        blade.destroy(); // also leaves the group
        state.mowed++;
      }
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.a)) this.grow(this.mower.x, this.mower.y);
    this.score.setText(state.mowed);
    state.mower_x = this.mower.x;
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Lawn });
```

- `update` runs once per tick, 60 times per second, with `delta` at 16.67 ms.
- `state` is a global object that already exists, empty. Keep your own values there, for tests and `sim` to see.
- The buttons `up down left right` are the arrow keys, `a` is Space and `b` is X.
- The pointer arrives as mouse events: `this.input.activePointer` has `isDown`, `x` and `y`.
- `JustDown` is true once for each press, and stays true until you ask, however late that is.
- `Math.random` is seeded: the same seed gives the same game.

For what must stop at walls and floors, Phaser has Arcade Physics. Its speeds are in pixels per second:

```js
// In the config: physics: { default: "arcade", arcade: { gravity: { y: 600 } } }
// In create():
this.physics.add.existing(this.player);
this.walls = this.physics.add.staticGroup([this.floor, this.block]); // the floor is a wall too
this.physics.add.collider(this.player, this.walls);
// In update():
this.player.body.setVelocityX(120);
state.grounded = this.player.body.blocked.down;
```

`this.physics.add.overlap(a, b, callback)` reports what touches without stopping it. The guide `physics-arcade` has the rest.

## tests.js: how you know it works

```js
test("driving right mows the grass in the way", () => {
  step(60, "right");
  assert(state.mowed > 4, "mowed " + state.mowed);
  assert(state.mower_x === 272);
});

test("each press of a sows once", () => {
  step(1, "a");
  step(1, "a"); // still held, so not another press
  assert(state.grown === 129);
  step(1); // let go
  step(1, "a");
  assert(state.grown === 130);
});
```

Each test starts a fresh game with seed 1. `step(30)` holds nothing, `"up+a"` holds two buttons, `"@160,90"` touches x 160, y 90, and `"@160,90+a"` does both.
Two steps in a row with the same button or touch are one long press. Put `step(1)` between them to let go.

## The loop

Write both files, then run the first two commands together with the tool `run`:

1. `check` finds typos and crashes, and draws the screen as text.
2. `test` checks the gameplay. A failed test shows its line and the `state`.
3. If you need a closer look: `sim` with the arguments `--ticks 300 --input up:60,none:30,@160,90:60 --ascii` shows the state, everything on screen and what the game logged with `console.log`. `--every 60` shows it every 60 ticks, and `--seed 2` starts with another seed.

`read_docs` opens any of Phaser's own guides for AI agents by name, and `search_api` searches its type definitions. The first of those guides follows.

