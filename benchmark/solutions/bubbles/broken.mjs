export default [
  {
    mistake: "a joker takes the last of several equal colours",
    caughtBy: "gives a joker the first of several equal colours",
    phaser: [["sizes.indexOf(Math.max(...sizes))", "sizes.lastIndexOf(Math.max(...sizes))"]],
    smolcade: [["if size > most then", "if size >= most then"]],
  },
  {
    mistake: "a blaster does not set off further blasters",
    caughtBy: "follows every rule in a long random game",
    phaser: [["for (const place of popped.values()) { // also visits what the blasters add", "for (const place of [...popped.values()]) {"]],
    smolcade: [[
      '  around_all(popped, function(nx, ny, near)\n    if near == "X" then pop_around(popped, nx, ny) end\n  end)',
      '  local before = new_set()\n  for _, place in ipairs(popped.list) do add(before, place[1], place[2]) end\n' +
        '  around_all(before, function(nx, ny, near)\n    if near == "X" then pop_around(popped, nx, ny) end\n  end)',
    ]],
  },
  {
    mistake: "a wall turns only one move around, not those after it",
    caughtBy: "flies in every direction and bounces off the walls",
    phaser: [["        bubble.side = -bubble.side;\n        x = bubble.x + dx * bubble.side;", "        x = bubble.x - dx * bubble.side;"]],
    smolcade: [["      bubble.side = -bubble.side\n      x = bubble.x + move[1] * bubble.side", "      x = bubble.x - move[1] * bubble.side"]],
  },
  {
    mistake: "the waiting time goes on after a shot instead of starting from 0",
    caughtBy: "fires with a fresh press of a, or by itself after 40 steps of waiting",
    phaser: [["    this.waiting = 0;\n    state.loaded", "    this.waiting %= 40;\n    state.loaded"]],
    smolcade: [["  g.waiting = 0\n", "  g.waiting = g.waiting % 40\n"]],
  },
  {
    mistake: "b that is still down from starting the new game swaps the bubbles",
    caughtBy: "is lost in row 11, stays over if b was already down, and starts again",
    phaser: [["this.held = { a: true, b: true };", "this.held = { a: true, b: false };"]],
    smolcade: [["b_held = true,", "b_held = false,"]],
  },
  {
    mistake: "a new row also moves the falling bubbles",
    caughtBy: "goes on with an empty field, and keeps two prizes",
    phaser: [["    this.field.clear();\n", "    this.field.clear();\n    for (const bubble of this.falling) bubble.y++;\n"]],
    smolcade: [["  g.field[0] = {}\n", "  g.field[0] = {}\n  for _, bubble in ipairs(g.falling) do bubble.y = bubble.y + 1 end\n"]],
  },
  {
    mistake: "a shot straight up starts on the right side in a straight row",
    caughtBy: "flies in every direction and bounces off the walls",
    phaser: [["state.aim <= 4 ? 8 : 10", "state.aim < 4 ? 8 : 10"]],
    smolcade: [["state.aim <= 4 and 8 or 10", "state.aim < 4 and 8 or 10"]],
  },
  {
    mistake: "a frozen bubble looks like a normal one",
    caughtBy: "draws every kind of bubble and the aim",
    phaser: [["r: 0x9d6b6b", "r: 0xff4d4d"]],
    smolcade: [['r = "#9d6b6b"', 'r = "#ff4d4d"']],
  },
  {
    mistake: "frozen bubbles do not count when the next colour is drawn",
    caughtBy: "counts frozen bubbles when it draws the next colour",
    phaser: [["bubble.kind.toUpperCase()));", "bubble.kind));"]],
    smolcade: [["present[kind:upper()] = true", "present[kind] = true"]],
  },
  {
    mistake: "a second prize is lost if the first is not used yet",
    caughtBy: "goes on with an empty field, and keeps two prizes",
    phaser: [["state.prizes++;", "state.prizes = 1;"]],
    smolcade: [["state.prizes = state.prizes + 1 end", "state.prizes = 1 end"]],
  },
  {
    mistake: "a bomb without neighbours counts as a miss",
    caughtBy: "pops a bomb without neighbours, for 10 points",
    phaser: [["      this.popAround(popped, start);\n", "      this.popAround(popped, start);\n      if (popped.size === 1) {\n        popped.clear();\n        this.field.delete(id(x, y));\n      }\n"]],
    smolcade: [["    pop_around(popped, x, y)\n  else", "    pop_around(popped, x, y)\n    if #popped.list == 1 then popped = new_set() g.field[y][x] = nil end\n  else"]],
  },
];
