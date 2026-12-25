import { tools } from "../../lib/score.mjs";
const { assert, same } = tools;

const square = ["number", "number"];
export const shape = { player: square, boxes: [square, square], moves: "number", won: "boolean" };

const BUTTON = { U: "up", D: "down", L: "left", R: "right" };
async function walk(g, path) {
  let s = await g.step(2);
  for (const move of path) s = await g.press(BUTTON[move]);
  return s;
}
const START = { player: [1, 3], boxes: [[3, 2], [3, 4]], moves: 0, won: false };
const WIN = "URRRRLDLLDRRR";
const only = (s) => ({ player: s.player, boxes: s.boxes, moves: s.moves, won: s.won });

export const checks = {
  async "starts with everything in place"(g) {
    same(only(await g.step(1)), START, "the state at the start");
  },
  async "moves one square per press, however long it is held"(g) {
    await g.step(1);
    const s = await g.step(30, "right");
    same([s.player, s.moves], [[2, 3], 1], "player and moves after holding right");
  },
  async "stops at walls and does not count those presses"(g) {
    const s = await walk(g, "LLUUUU");
    same([s.player, s.moves], [[1, 1], 2], "player and moves after walking into walls");
    const inner = await walk(g, "DDRRRR");
    same([inner.player, inner.moves], [[4, 3], 7], "player and moves at the wall inside the level");
  },
  async "pushes a box"(g) {
    const s = await walk(g, "UR" + "R");
    same([s.player, s.boxes, s.moves], [[3, 2], [[4, 2], [3, 4]], 3], "player, boxes and moves after a push");
  },
  async "cannot push a box into a wall"(g) {
    const s = await walk(g, "RRUUUU");
    same([s.player, s.boxes[0], s.moves], [[3, 2], [3, 1], 3], "player, first box and moves with the box at the wall");
  },
  async "cannot push two boxes at once"(g) {
    const s = await walk(g, "UURR" + "DDD");
    same([s.player, s.boxes, s.moves], [[3, 2], [[3, 3], [3, 4]], 5], "player, boxes and moves with two boxes in a row");
  },
  async "is won with both boxes on targets, then ignores moves"(g) {
    const almost = await walk(g, WIN.slice(0, -1));
    same(almost.won, false, "won before the last push");
    const s = await walk(g, "R");
    same([s.boxes, s.won, s.moves], [[[6, 2], [6, 4]], true, WIN.length], "boxes, won and moves after the last push");
    same(only(await walk(g, "LU")), only(s), "the state after pressing more buttons");
  },
  async "starts again with b"(g) {
    await walk(g, "URRR");
    same(only(await g.press("b")), START, "the state after pressing b");
    await walk(g, WIN);
    same(only(await g.press("b")), START, "the state after pressing b in a won level");
    same((await walk(g, "R")).player, [2, 3], "the player after starting again and moving");
  },
  async "draws the walls, player, boxes, targets and moves"(g) {
    await walk(g, "R");
    const at = (c, r) => g.drawn(70 + 20 * c, 30 + 20 * r, 8, 8);
    for (const [name, c, r] of [["wall", 0, 0], ["wall", 9, 6], ["wall", 5, 3], ["player", 2, 3], ["box", 3, 2], ["box", 3, 4], ["target", 6, 2], ["target", 6, 4]]) {
      assert((await at(c, r)) > 0.15, `a ${name} should be drawn at column ${c}, row ${r}`);
    }
    assert((await at(1, 3)) < 0.5, "the player should no longer be drawn where it started");
    assert((await g.drawn(160, 10, 320, 20)) > 0.001, "the moves should be drawn at the top");
    // Pushes the first box one square on. Then its old place looks like the player, not like a box.
    await g.redraws([160, 10, 320, 20], () => walk(g, "UR"), "the number of moves");
    const look = await g.look();
    const picture = (c, r) => look(70 + 20 * c, 30 + 20 * r, 14, 14);
    assert(picture(4, 2) !== picture(4, 1), "the box should be drawn where it was pushed to");
    assert(picture(3, 2) !== picture(3, 4), "the box should no longer be drawn where it was");
  },
};
