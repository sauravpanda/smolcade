import { tools } from "../../lib/score.mjs";
const { assert, near, same } = tools;

const point = ["number", "number"];
export const shape = { blocks: [point, point, point], held: "number", sorted: "number", mistakes: "number", won: "boolean" };

const START = [[60, 40], [160, 40], [260, 40]];
const BIN = [[160, 140], [260, 140], [60, 140]];

function at(actual, [x, y], what, tolerance = 1.5) {
  near(actual[0], x, tolerance, `x of ${what}`);
  near(actual[1], y, tolerance, `y of ${what}`);
}
/** Drags in small steps, as a finger does, then lets go. */
async function drag(g, from, to) {
  await g.step(3, `@${from.join(",")}`);
  for (let i = 1; i <= 10; i++) {
    await g.step(1, `@${from.map((v, k) => v + ((to[k] - v) * i) / 10).join(",")}`);
  }
  await g.step(3, `@${to.join(",")}`);
  return g.step(4);
}
async function win(g) {
  let s;
  for (const i of [0, 1, 2]) s = await drag(g, START[i], BIN[i]);
  return s;
}

export const checks = {
  async "starts with the blocks in place"(g) {
    const s = await g.step(1);
    START.forEach((p, i) => at(s.blocks[i], p, `block ${i + 1}`));
    same([s.held, s.sorted, s.mistakes, s.won], [0, 0, 0, false], "held, sorted, mistakes and won");
  },
  async "moves a held block with the pointer"(g) {
    await g.step(2);
    let s = await g.step(3, "@165,45");
    same(s.held, 2, "held after touching block 2");
    s = await g.step(3, "@120,90");
    at(s.blocks[1], [120, 90], "block 2 with the pointer at 120,90");
    s = await g.step(20, "@200,100");
    at(s.blocks[1], [200, 100], "block 2 with the pointer at 200,100");
    at(s.blocks[0], START[0], "block 1 meanwhile");
  },
  async "sorts a block into its own bin"(g) {
    await g.step(2);
    const s = await drag(g, START[0], [150, 130]);
    at(s.blocks[0], BIN[0], "block 1 in the red bin");
    same([s.held, s.sorted, s.mistakes, s.won], [0, 1, 0, false], "held, sorted, mistakes and won");
  },
  async "sends a block back from anywhere else"(g) {
    await g.step(2);
    let s = await drag(g, START[0], BIN[1]);
    at(s.blocks[0], START[0], "block 1 after the wrong bin");
    same([s.sorted, s.mistakes], [0, 1], "sorted and mistakes after the wrong bin");
    s = await drag(g, START[2], [100, 90]);
    at(s.blocks[2], START[2], "block 3 after a drop beside the bins");
    same([s.sorted, s.mistakes], [0, 2], "sorted and mistakes after a drop beside the bins");
    s = await drag(g, START[0], [BIN[0][0] + 24, BIN[0][1]]);
    at(s.blocks[0], START[0], "block 1 after a drop just beside its bin");
    same([s.sorted, s.mistakes], [0, 3], "sorted and mistakes after a drop just beside the bin");
    s = await g.press("b");
    same([s.sorted, s.mistakes], [0, 0], "sorted and mistakes after pressing b");
  },
  async "keeps sorted blocks in their bins"(g) {
    await g.step(2);
    await drag(g, START[1], BIN[1]);
    let s = await g.step(5, `@${BIN[1].join(",")}`);
    same(s.held, 0, "held after touching a sorted block");
    s = await drag(g, BIN[1], [160, 90]);
    at(s.blocks[1], BIN[1], "the sorted block");
    same([s.sorted, s.mistakes], [1, 0], "sorted and mistakes after touching a sorted block");
  },
  async "ignores a touch that starts beside the blocks"(g) {
    await g.step(2);
    same((await g.step(3, "@75,40")).held, 0, "held after touching just beside block 1");
    await g.step(4);
    await g.step(3, "@110,40");
    let s = await g.step(10, "@160,40");
    same(s.held, 0, "held after sliding onto a block");
    s = await g.step(5);
    same(s.mistakes, 0, "mistakes after sliding onto a block");
    at(s.blocks[1], START[1], "block 2");
  },
  async "holds one block at a time"(g) {
    await g.step(2);
    await g.step(3, "@60,40");
    await g.step(3, "@160,40");
    const s = await g.step(3, "@200,80");
    same(s.held, 1, "held after passing over block 2");
    at(s.blocks[1], START[1], "block 2");
  },
  async "is won with all three sorted, and b starts again"(g) {
    await g.step(2);
    let s = await win(g);
    same([s.sorted, s.mistakes, s.won], [3, 0, true], "sorted, mistakes and won");
    s = await g.press("b");
    START.forEach((p, i) => at(s.blocks[i], p, `block ${i + 1} after pressing b`));
    same([s.sorted, s.mistakes, s.won], [0, 0, false], "sorted, mistakes and won after pressing b");
    same((await win(g)).won, true, "won after playing again");
  },
  async "draws the bins, the blocks and the mistakes"(g) {
    await g.step(2);
    for (const p of [...START, ...BIN]) assert((await g.drawn(...p, 14, 14)) > 0.9, `something should be drawn at ${p}`);
    // Red, green or blue must be the strongest part of each colour.
    const colour = async (p) => {
      const value = Number(await g.picture(...p, 1, 1));
      const parts = [value >> 16, (value >> 8) & 255, value & 255];
      return parts.indexOf(Math.max(...parts));
    };
    for (const i of [0, 1, 2]) {
      const name = ["red", "green", "blue"][i];
      same(await colour(START[i]), i, `the strongest part (0 red, 1 green, 2 blue) of the ${name} block's colour`);
      same(await colour(BIN[i]), i, `the strongest part (0 red, 1 green, 2 blue) of the ${name} bin's colour`);
    }
    await g.step(3, "@60,40");
    await g.step(3, `@${BIN[1].join(",")}`);
    same(await colour(BIN[1]), 0, "the strongest part of the colour where the red block is held over the green bin");
    const top = [40, 10, 80, 20];
    await g.redraws(top, () => g.step(4), "the number of mistakes");
    await g.step(3, "@60,40");
    await g.step(3, "@110,90");
    assert((await g.drawn(110, 90, 12, 12)) > 0.9, "a held block should be drawn at the pointer");
    assert((await g.drawn(60, 40, 12, 12)) < 0.1, "a held block should leave its place");
    assert((await g.drawn(40, 10, 80, 20)) > 0.005, "the mistakes should be drawn in the top left corner");
  },
};
