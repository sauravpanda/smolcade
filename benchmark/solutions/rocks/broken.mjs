export default [
  {
    mistake: "a second shot can hit a piece in the step in which it appeared",
    caughtBy: "lets shots pass the pieces that appeared in the same step",
    phaser: [["r.born < state.steps && touch", "touch"]],
    smolcade: [["rock.born < state.steps and touch", "touch"]],
  },
  {
    mistake: "things do not touch across the joined edges",
    caughtBy: "follows every rule in random games",
    phaser: [["Math.min(Math.abs(a - b), size - Math.abs(a - b))", "Math.abs(a - b)"]],
    smolcade: [["return math.min(d, size - d)", "return d"]],
  },
  {
    mistake: "a jump cuts a longer safe time down to 8",
    caughtBy: "jumps with a fresh press of b, as long as jumps are left",
    phaser: [["state.safe = Math.max(state.safe, 8)", "state.safe = 8"]],
    smolcade: [["state.safe = math.max(state.safe, 8)", "state.safe = 8"]],
  },
  {
    mistake: "the count for the next visitor goes on during a pause",
    caughtBy: "is won after three waves",
    phaser: [["if (!paused) this.quiet++", "this.quiet++"]],
    smolcade: [["if not paused then g.quiet = g.quiet + 1 end", "g.quiet = g.quiet + 1"]],
  },
  {
    mistake: "three shots at once go on after a life is lost",
    caughtBy: "follows every rule in random games",
    phaser: [["    state.triple = 0;\n    state.safe = 30;", "    state.safe = 30;"]],
    smolcade: [["  state.triple = 0\n  state.safe = 30", "  state.safe = 30"]],
  },
  {
    mistake: "b that is still down from starting the new game makes the ship jump",
    caughtBy: "is lost without lives, stays over if b was already down, and starts again",
    phaser: [["this.bHeld = true;", "this.bHeld = false;"]],
    smolcade: [["b_held = true", "b_held = false"]],
  },
  {
    mistake: "a rock destroyed by a bullet gives points too",
    caughtBy: "is lost without lives, stays over if b was already down, and starts again",
    phaser: [["if (byShip) this.reward(rock);", "this.reward(rock);"]],
    smolcade: [["if by_ship then reward(rock) end", "reward(rock)"]],
  },
  {
    mistake: "an iron rock looks like a middle rock",
    caughtBy: "draws everything, and only what is there",
    phaser: [["0xb5651d", "0xc9ada7"]],
    smolcade: [["#b5651d", "#c9ada7"]],
  },
  {
    mistake: "the points for a second shield never give an extra life",
    caughtBy: "hits iron with bullets, and gives a life for the points of a second shield",
    phaser: [["else if (state.shield) this.addPoints(100);", "else if (state.shield) state.score += 100;"]],
    smolcade: [["      add_points(100)\n", "      state.score = state.score + 100\n"]],
  },
  {
    mistake: "a shot that touches a rock and the visitor destroys the visitor, not the rock",
    caughtBy: "follows every rule in other random games",
    phaser: [[
      "    if (this.hitsRock(shot, true)) return true;\n    if (!this.visitor || !touch(shot, SHOT, this.visitor, VISITOR)) return false;",
      "    if (!this.visitor || !touch(shot, SHOT, this.visitor, VISITOR)) return this.hitsRock(shot, true);",
    ]],
    smolcade: [[
      "  if hits_rock(shot, true) then return true end\n  if not g.visitor or not touch(shot, SHOT, g.visitor, VISITOR) then return false end",
      "  if not g.visitor or not touch(shot, SHOT, g.visitor, VISITOR) then return hits_rock(shot, true) end",
    ]],
  },
  {
    mistake: "the visitor shoots straight, not slanting, if one distance is exactly double the other",
    caughtBy: "follows every rule in random games",
    phaser: [["Math.abs(dx) > 2 *", "Math.abs(dx) >= 2 *"], ["Math.abs(dy) > 2 *", "Math.abs(dy) >= 2 *"]],
    smolcade: [["math.abs(dx) > 2 *", "math.abs(dx) >= 2 *"], ["math.abs(dy) > 2 *", "math.abs(dy) >= 2 *"]],
  },
];
