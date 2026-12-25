import { tools } from "../../lib/score.mjs";
const { assert, same } = tools;

export const shape = { faces: Array(8).fill("number"), up: Array(8).fill("boolean"), turns: "number", won: "boolean" };

const corner = (i) => [36 + 66 * (i % 4), 20 + 80 * Math.floor(i / 4)];
const tap = (g, i) => g.tap(corner(i)[0] + 25, corner(i)[1] + 30);
const upOnly = (...cards) => Array.from({ length: 8 }, (_, i) => cards.includes(i));
const partner = (s, i) => s.faces.findIndex((f, k) => k !== i && f === s.faces[i]);
const stranger = (s, i) => s.faces.findIndex((f) => f !== s.faces[i]);

async function win(g) {
  let s = await g.step(1);
  for (let i = 0; i < 8; i++) {
    if (s.up[i]) continue;
    await tap(g, i);
    s = await tap(g, partner(s, i));
  }
  return s;
}

export const checks = {
  async "starts with 4 pairs, all face down"(g) {
    const s = await g.step(1);
    same([...s.faces].sort(), [1, 1, 2, 2, 3, 3, 4, 4], "the faces, sorted");
    same([s.up, s.turns, s.won], [upOnly(), 0, false], "up, turns and won");
  },
  async "shuffles the cards"(g, restart) {
    const seen = new Set();
    for (const seed of [1, 2, 3, 4, 5]) seen.add((await (await restart(seed)).step(1)).faces.join());
    assert(seen.size >= 3, `the cards should be shuffled, only saw ${[...seen].join(" and ")}`);
  },
  async "turns up the touched card once"(g) {
    await g.step(1);
    let s = await tap(g, 6);
    same([s.up, s.turns], [upOnly(6), 0], "up and turns after touching card 7");
    s = await tap(g, 6);
    same([s.up, s.turns], [upOnly(6), 0], "up and turns after touching card 7 again");
    s = await g.tap(160, 90);
    same(s.up, upOnly(6), "up after touching between the cards");
  },
  async "keeps a pair face up"(g) {
    let s = await g.step(1);
    const other = partner(s, 0);
    await tap(g, 0);
    s = await tap(g, other);
    same([s.up, s.turns], [upOnly(0, other), 1], "up and turns after finding a pair");
    s = await g.step(120);
    same([s.up, s.won], [upOnly(0, other), false], "up and won 2 seconds later");
  },
  async "turns other cards back after 1 second and ignores touches meanwhile"(g) {
    let s = await g.step(1);
    const other = stranger(s, 0);
    const third = [1, 2, 3, 4].find((i) => i !== other);
    await tap(g, 0);
    s = await tap(g, other);
    same([s.up, s.turns], [upOnly(0, other), 1], "up and turns after two different cards");
    s = await tap(g, third);
    same(s.up, upOnly(0, other), "up after touching a third card");
    s = await g.step(30);
    same(s.up, upOnly(0, other), "up after about three quarters of a second");
    s = await g.step(35);
    same([s.up, s.turns], [upOnly(), 1], "up and turns after more than a second");
    s = await tap(g, third);
    same(s.up, upOnly(third), "up after touching a card again");
  },
  async "is won with all pairs, and the next touch starts again"(g) {
    const s = await win(g);
    same([s.up, s.turns, s.won], [Array(8).fill(true), 4, true], "up, turns and won after finding every pair");
    const again = await tap(g, 0);
    same([again.up, again.turns, again.won], [upOnly(), 0, false], "up, turns and won after the next touch");
    same([...again.faces].sort(), [1, 1, 2, 2, 3, 3, 4, 4], "the new faces, sorted");
    const orders = new Set([s.faces.join(), again.faces.join()]);
    for (let i = 0; i < 3; i++) {
      await win(g);
      orders.add((await tap(g, 0)).faces.join());
    }
    assert(orders.size >= 3, "each new game should shuffle the cards again");
  },
  async "draws every card, and shows the number of a card that is up"(g) {
    await g.step(1);
    for (let i = 0; i < 8; i++) {
      assert((await g.drawn(corner(i)[0] + 25, corner(i)[1] + 30, 40, 50)) > 0.9, `card ${i + 1} should be drawn`);
    }
    const look = () => g.picture(corner(2)[0] + 25, corner(2)[1] + 30, 40, 50);
    const before = await look();
    await tap(g, 2);
    assert((await look()) !== before, "card 3 should look different face up");
    // Every number that shows up in card 3 over a few games must have its own look.
    const looks = new Map();
    for (let i = 0; i < 12 && looks.size < 3; i++) {
      const s = await win(g);
      looks.set(s.faces[2], await look());
      await g.tap(160, 90);
    }
    assert(looks.size >= 2, "card 3 should not have the same number in every game");
    assert(new Set(looks.values()).size === looks.size, "different numbers should look different");
    assert((await look()) === before, "card 3 should look as before when it is face down again");
  },
};
