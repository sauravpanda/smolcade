import { tools } from "../../lib/score.mjs";
const { assert, same } = tools;

export const shape = { board: Array(9).fill("string"), turn: "string", winner: "string" };

const centre = (n) => [85 + 50 * ((n - 1) % 3) + 25, 15 + 50 * Math.floor((n - 1) / 3) + 25];
async function play(g, squares) {
  let s = await g.step(2);
  for (const n of squares) s = await g.tap(...centre(n));
  return s;
}
const EMPTY = Array(9).fill("");

export const checks = {
  async "starts empty with X to play"(g) {
    const s = await g.step(1);
    same([s.board, s.turn, s.winner], [EMPTY, "X", ""], "board, turn and winner");
  },
  async "takes turns and fills the touched square"(g) {
    const s = await play(g, [5, 1, 9]);
    same(s.board, ["O", "", "", "", "X", "", "", "", "X"], "the board after touching 5, 1 and 9");
    same([s.turn, s.winner], ["O", ""], "turn and winner");
  },
  async "takes the square touched near its corners"(g) {
    await g.step(1);
    await g.tap(90, 20);
    const s = await g.tap(230, 160);
    same(s.board, ["X", "", "", "", "", "", "", "", "O"], "the board after touching two far corners");
  },
  async "ignores taken squares and touches outside the board"(g) {
    await play(g, [5, 5]);
    await g.tap(40, 90);
    await g.tap(280, 90);
    const s = await g.tap(160, 174);
    same([s.board, s.turn], [["", "", "", "", "X", "", "", "", ""], "O"], "board and turn");
  },
  async "places one mark per touch"(g) {
    await g.step(1);
    await g.step(30, "@110,40");
    const s = await g.step(30, "@160,40");
    same(s.board, ["X", ...EMPTY.slice(1)], "the board after holding and sliding");
  },
  async "finds all eight winning lines, for X and for O"(g, restart) {
    const lines = [[1, 2, 3], [4, 5, 6], [7, 8, 9], [1, 4, 7], [2, 5, 8], [3, 6, 9], [1, 5, 9], [3, 5, 7]];
    for (const [i, line] of lines.entries()) {
      const others = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => !line.includes(n));
      const forX = i % 2 === 0;
      // The loser's squares must not form a line of their own.
      const loser = others.filter((_, k) => [0, 1, 3].includes(k));
      const loses = lines.some((l) => l.every((n) => loser.includes(n)));
      const rest = loses ? [others[0], others[2], others[3]] : loser;
      const order = forX ? [line[0], rest[0], line[1], rest[1], line[2]] : [rest[0], line[0], rest[1], line[1], rest[2], line[2]];
      const s = await play(await restart(1), order);
      same(s.winner, forX ? "X" : "O", `the winner after touching ${order.join(", ")}`);
    }
  },
  async "calls a full board a draw"(g) {
    const s = await play(g, [1, 2, 3, 5, 4, 6, 8, 7, 9]);
    same(s.winner, "draw", "the winner of a full board");
    const cleared = await g.tap(20, 90);
    same([cleared.board, cleared.winner], [EMPTY, ""], "board and winner after touching beside the board");
  },
  async "finds a line that is made by the last mark"(g) {
    same((await play(g, [1, 2, 3, 4, 5, 6, 8, 7, 9])).winner, "X", "the winner when the ninth mark makes a line");
  },
  async "clears the board with the next touch after the end"(g) {
    const s = await play(g, [1, 4, 2, 5, 3]);
    same(s.winner, "X", "the winner");
    const cleared = await g.tap(...centre(9));
    same([cleared.board, cleared.turn, cleared.winner], [EMPTY, "X", ""], "board, turn and winner after the next touch");
    same((await play(g, [9])).board, [...EMPTY.slice(1), "X"], "the board after the first touch of the new game");
  },
  async "draws the board and the marks"(g) {
    await g.step(1);
    const [x, y] = centre(5);
    assert((await g.drawn(160, 90, 150, 150)) > 0.01, "the board should be drawn");
    const before = await g.picture(x, y, 40, 40);
    await g.tap(x, y);
    await g.tap(...centre(1));
    assert((await g.picture(x, y, 40, 40)) !== before, "a mark should appear in the middle square");
    // Mirrored places may be cut by the grid in the same way, so X and O are compared in one square.
    const first = await g.picture(x, y, 40, 40);
    for (const n of [2, 3, 8]) await g.tap(...centre(n)); // O in 1, X in 5 and 2, O in 3, X in 8
    await g.tap(20, 90);
    await g.tap(...centre(1));
    await g.tap(x, y);
    assert((await g.picture(x, y, 40, 40)) !== first, "X and O should look different");
  },
};
