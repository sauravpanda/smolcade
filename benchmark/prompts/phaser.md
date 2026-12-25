# Phaser {version}

The game is one file, `main.js`. `Phaser` is already loaded as a global, so do not import it. There is no HTML file to write, and there are no image or sound files: draw with shapes and text.

```js
class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.player = this.add.rectangle(160, 90, 20, 20, 0x4cc9f0); // x and y are its centre
    this.score = this.add.text(4, 4, "0", { fontSize: "12px" });
    state.score = 0;
  }
  update(time, delta) {
    if (this.keys.right.isDown) this.player.x += 2;
    if (Phaser.Input.Keyboard.JustDown(this.keys.a)) state.score++;
    this.score.setText(state.score);
  }
}
new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
```

- `update` runs once per tick, 60 times per second, with `delta` at 16.67 ms.
- `state` is a global object that already exists, empty. Tests and `sim` show what is in it.
- The buttons `up down left right` are the arrow keys, `a` is Space and `b` is X. The pointer arrives as mouse events.
- `Math.random` is seeded: the same seed gives the same game.

## tests.js: how you know it works

```js
test("holding right moves the player", () => {
  step(30, "right"); // hold a button for 30 ticks
  assert(state.player_x > 160, "player_x is " + state.player_x);
});
```

Each test starts a fresh game with seed 1. `step(30)` holds nothing, `"up+a"` holds two buttons, `"@160,90"` touches x 160, y 90, and `"@160,90+a"` does both.

## The commands of `run`

1. `check` loads the game and runs 60 ticks. It finds typos and crashes.
2. `test` runs `tests.js`.
3. `sim` with arguments such as `--ticks 300 --input up:60,none:30,@160,90:60 --seed 2 --every 60 --ascii` shows what happened: the state, everything on screen and what the game logged with `console.log`.

`read_docs` opens any of Phaser's own guides for AI agents by name, and `search_api` searches its type definitions. The first of those guides follows.

