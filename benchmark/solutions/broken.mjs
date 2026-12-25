// Small changes to the correct solutions, each made in both engines.

// Deliberately broken games. Each entry puts the same mistake into the correct
// Smolcade and Phaser solutions, as [text to find, replacement] pairs, and
// names the hidden check that must notice it.
export const BROKEN = [
  {
    game: "catch",
    mistake: "the paddle leaves the screen on the right",
    caughtBy: "moves the paddle at the right speed and stops at both edges",
    smolcade: [["math.min(screen.w - 40, paddle.x + 4)", "paddle.x + 4"]],
    phaser: [["Math.min(300, this.paddle.x + 4)", "this.paddle.x + 4"]],
  },
  {
    game: "catch",
    mistake: "state is right, but the ball is never drawn",
    caughtBy: "draws the paddle, the ball and the score",
    smolcade: [["start()\n\nfunction update()", "start()\nball.visible = false\n\nfunction update()"]],
    phaser: [["10, 8, 8, 0xffffff);", "10, 8, 8, 0xffffff).setVisible(false);"]],
  },
  {
    game: "dodge",
    mistake: "the second block passes through the player",
    caughtBy: "ends when a block touches the player, and a starts again",
    smolcade: [["if hit(block, player)", "if i ~= 2 and hit(block, player)"]],
    phaser: [["if (dx < 14", "if (i !== 1 && dx < 14"]],
  },
  {
    game: "breakout",
    mistake: "the ball goes straight through bricks",
    caughtBy: "breaks one brick and bounces back down",
    smolcade: [["      state.vy = -state.vy\n", ""]],
    phaser: [["      this.vy = -this.vy;\n", ""]],
  },
  {
    game: "crossing",
    mistake: "holding a button keeps hopping",
    caughtBy: "hops 20 pixels per press, however long it is held",
    smolcade: [['input.pressed("right")', 'input.down("right")']],
    phaser: [["pressed(keys.right)", "keys.right.isDown"]],
  },
  {
    game: "flappy",
    mistake: "the gap is always at the same height",
    caughtBy: "puts the gap at different heights",
    smolcade: [["math.random(55, 125)", "90"]],
    phaser: [["Phaser.Math.Between(55, 125)", "90"]],
  },
  {
    game: "sokoban",
    mistake: "a box can be pushed into another box",
    caughtBy: "cannot push two boxes at once",
    smolcade: [[" or box_at(c + dc, r + dr) then", " then"]],
    phaser: [[' || boxAt(c + dc, r + dr)) return', ") return"]],
  },
  {
    game: "tictactoe",
    mistake: "one diagonal does not win",
    caughtBy: "finds all eight winning lines, for X and for O",
    smolcade: [[", { 3, 5, 7 },", ","]],
    phaser: [[", [2, 4, 6]]", "]"]],
  },
  {
    game: "memory",
    mistake: "a third card can be turned while two are showing",
    caughtBy: "turns other cards back after 1 second and ignores touches meanwhile",
    smolcade: [["state.wait > 0 or not i", "not i"]],
    phaser: [["this.waiting || state.up[i]", "state.up[i]"]],
  },
  {
    game: "whack",
    mistake: "holding the pointer down keeps counting",
    caughtBy: "counts a long touch once",
    smolcade: [["if x and not state.touching then touch", "if x then touch"]],
    phaser: [["      if (--this.stay === 0)", "      if (this.input.activePointer.isDown) this.touch(this.input.activePointer);\n      if (--this.stay === 0)"]],
  },
  {
    game: "sorter",
    mistake: "a block can be dropped anywhere",
    caughtBy: "sends a block back from anywhere else",
    smolcade: [["if inside(block[1], block[2], BINS[i], 20) then", "if block then"]],
    phaser: [["if (Math.abs(block.x - x) <= 20 && Math.abs(block.y - y) <= 20) {", "if (block) {"]],
  },
];

/** Correct games written another way, as changes to the correct solutions. These must pass. */
export const VARIANTS = [
  {
    game: "breakout",
    change: "the ball is put on top of the paddle, and over is also true after a win",
    smolcade: [
      ["    state.vy = -2\n", "    state.vy = -2\n    ball.y = paddle.y - 6\n"],
      ["state.won = state.bricks == 0", "state.won = state.bricks == 0\n      state.over = state.won"],
    ],
    phaser: [
      ["      this.vy = -2;\n      this.vx =", "      this.vy = -2;\n      ball.y = 164;\n      this.vx ="],
      ["state.won = state.bricks === 0;", "state.over = state.won = state.bricks === 0;"],
    ],
  },
];
