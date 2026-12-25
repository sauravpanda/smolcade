import { tools } from "../../lib/score.mjs";
const { assert, near, same } = tools;

export const shape = { player_x: "number", player_y: "number", blocks_x: ["number", "number", "number"], seconds: "number", over: "boolean" };

export const checks = {
  async "starts with everything in place"(g) {
    const s = await g.step(1);
    near(s.player_x, 154, 1, "player_x");
    near(s.player_y, 84, 1, "player_y");
    s.blocks_x.forEach((x, i) => near(x, 0, 5, `blocks_x of block ${i + 1}`));
    same([s.seconds, s.over], [0, false], "seconds and over");
  },
  async "moves the player in all four directions, also diagonally"(g) {
    await g.step(1);
    let s = await g.step(10, "up");
    near(s.player_y, 64, 4, "player_y after 10 ticks of up");
    near(s.player_x, 154, 0.01, "player_x after going up");
    s = await g.step(10, "down+right");
    near(s.player_y, 84, 6, "player_y after 10 ticks of down and right");
    near(s.player_x, 174, 4, "player_x after 10 ticks of down and right");
    s = await g.step(20, "left");
    near(s.player_x, 134, 6, "player_x after 20 ticks of left");
  },
  async "keeps the player on screen"(g) {
    // This route stays clear of the blocks, by at least 10 ticks everywhere.
    await g.step(1);
    await g.step(13, "up"); // to y 58, between two rows
    near((await g.step(90, "right")).player_x, 308, 1, "player_x at the right edge");
    near((await g.step(40, "up")).player_y, 0, 1, "player_y at the top edge");
    near((await g.step(160, "left")).player_x, 0, 1, "player_x at the left edge");
    const s = await g.step(90, "down");
    near(s.player_y, 168, 1, "player_y at the bottom edge");
    same(s.over, false, "over after passing between the blocks");
  },
  async "moves the blocks at their own speeds"(g) {
    const a = await g.step(10);
    const b = await g.step(40);
    [40, 60, 80].forEach((d, i) => near(b.blocks_x[i] - a.blocks_x[i], d, 4, `the distance block ${i + 1} moves in 40 ticks`));
  },
  async "turns the blocks around at both sides"(g) {
    await g.step(13, "up"); // y 58: clear of all three rows
    const states = await g.trace(700);
    same(states.at(-1).over, false, "over after dodging for 12 seconds");
    [1, 1.5, 2].forEach((speed, i) => {
      const xs = states.map((s) => s.blocks_x[i]);
      assert(Math.max(...xs) >= 300 && Math.max(...xs) <= 308, `block ${i + 1} should turn at x 304, got ${Math.max(...xs)}`);
      assert(Math.min(...xs.slice(400)) >= -4 && Math.min(...xs) <= 4, `block ${i + 1} should turn at x 0, got ${Math.min(...xs)}`);
      const back = xs[Math.round(304 / speed) + 40 - 13];
      near(back, 304 - 40 * speed, 10, `block ${i + 1} on its way back`);
    });
  },
  async "counts the seconds"(g) {
    await g.step(13, "up");
    same((await g.step(120 - 13 + 20)).seconds, 2, "seconds after 140 ticks");
    same((await g.step(480)).seconds, 10, "seconds after 620 ticks");
  },
  async "ends when a block touches the player, and a starts again"(g) {
    const states = await g.trace(130);
    const end = states.findIndex((s) => s.over);
    near(end, 92, 4, "the tick when block 2 hits a player who stays put");
    const s = await g.step(90, "up");
    same([s.over, s.seconds], [true, 1], "over and seconds after the hit");
    near(s.player_y, 84, 1, "player_y while over");
    near(s.blocks_x[0], states[end].blocks_x[0], 4, "the first block while over");
    const again = await g.press("a");
    same([again.over, again.seconds], [false, 0], "over and seconds after pressing a");
    near(again.blocks_x[2], 10, 10, "the third block after pressing a");
  },
  async "ends for the other two blocks as well, and puts the player back"(g, restart) {
    for (const [i, [way, ticks, y, hit]] of [["up", 27, 30, 142], ["down", 28, 140, 71]].entries()) {
      if (i) g = await restart(1);
      near((await g.step(ticks, way)).player_y, y, 4, "player_y in the row of a block");
      same((await g.step(hit - ticks - 6)).over, false, "over just before the block arrives");
      same((await g.step(12)).over, true, `over after waiting in the row of block ${i ? 3 : 1}`);
      const again = await g.press("a");
      same(again.over, false, "over after pressing a");
      near(again.player_y, 84, 1, "player_y after pressing a");
    }
  },
  async "draws the player, the blocks and the seconds"(g) {
    const s = await g.step(30, "up");
    assert((await g.drawn(s.player_x + 6, s.player_y + 6, 6, 6)) > 0.9, "the player should be drawn at player_x, player_y");
    for (const [i, y] of [30, 80, 140].entries()) {
      assert((await g.drawn(s.blocks_x[i] + 8, y + 8, 8, 8)) > 0.9, `block ${i + 1} should be drawn at its x`);
    }
    assert((await g.drawn(40, 14, 80, 28)) > 0.005, "the seconds should be drawn in the top left corner");
    await g.redraws([40, 14, 80, 28], () => g.step(50), "the number of seconds");
  },
};
