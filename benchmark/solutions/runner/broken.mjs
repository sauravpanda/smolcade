export default [
  {
    mistake: "the second jump is not given back after landing",
    caughtBy: "jumps, once more in the air, and never above the limit",
    phaser: [["      state.rise = 0;\n      this.secondJump = true;\n    } else {", "      state.rise = 0;\n    } else {"]],
    smolcade: [["    state.rise = 0\n    state.second_jump = true\n  else", "    state.rise = 0\n  else"]],
  },
  {
    mistake: "a press of up made while ducking is remembered",
    caughtBy: "ducks, falls fast, and loses a jump while ducking",
    phaser: [["this.upWasHeld = up;", "this.upWasHeld = up && !this.keys.down.isDown;"]],
    smolcade: [["state.up_was_held = up\n", "state.up_was_held = up and not input.down(\"down\")\n"]],
  },
  {
    mistake: "a crate that is met during the safe time stays",
    caughtBy: "crates break, hurt and can be stood on",
    phaser: [["      case \"c\":\n        this.remove(thing);", "      case \"c\":\n        if (state.ducking || state.safe === 0) this.remove(thing);"]],
    smolcade: [["  elseif kind == \"c\" then\n    remove_thing(thing)", "  elseif kind == \"c\" then\n    if state.ducking or state.safe == 0 then remove_thing(thing) end"]],
  },
  {
    mistake: "a shield that is used up gives no safe time",
    caughtBy: "bars hurt, a shield helps once, and hits leave a safe time",
    phaser: [["if (state.shield) state.shield = false;\n    else this.loseLife();\n    state.safe = 6;", "if (state.shield) { state.shield = false; return; }\n    this.loseLife();\n    state.safe = 6;"]],
    smolcade: [["    state.shield = false\n  else\n    lose_life()", "    state.shield = false\n    return\n  else\n    lose_life()"]],
  },
  {
    mistake: "a shield is also used up by falling into a gap",
    caughtBy: "falls into gaps, with a shield and while safe",
    phaser: [["        state.height = 4;", "        state.shield = false;\n        state.height = 4;"]],
    smolcade: [["      state.height = 4\n", "      state.shield = false\n      state.height = 4\n"]],
  },
  {
    mistake: "birds do not notice that they flew into the runner",
    caughtBy: "birds fly, hurt and can be jumped on",
    phaser: [["if (this.inRunner(bird)) this.meet(bird, false);", ""]],
    smolcade: [["    if in_runner(bird) then meet(bird, false) end\n", ""]],
  },
  {
    mistake: "a missed coin does not end the streak",
    caughtBy: "coins make a streak, and a magnet pulls them",
    phaser: [["if (this.things.some((t) => t.kind === \"o\" && t.col < first)) state.streak = 0;", ""]],
    smolcade: [["    if thing.kind == \"o\" then state.streak = 0 end\n", ""]],
  },
  {
    mistake: "a new game goes on with the numbers of the last track",
    caughtBy: "is over without lives, and a new game starts from the beginning",
    phaser: [["    this.number = 55;\n", "    this.number ??= 55;\n"]],
    smolcade: [["  state.number = 55\n", "  state.number = state.number or 55\n"]],
  },
  {
    mistake: "the runner is drawn upright while ducking",
    caughtBy: "draws the runner, the ground and all things in their places",
    phaser: [["if (!state.ducking) g.fillRect", "g.fillRect"]],
    smolcade: [["state.ducking and 14 or 30", "30"]],
  },
  {
    mistake: "bouncing off a bird does not give the second jump back",
    caughtBy: "birds fly, hurt and can be jumped on",
    phaser: [["        state.rise = 2;\n        this.secondJump = true;\n        return;", "        state.rise = 2;\n        return;"]],
    smolcade: [["      state.rise = 2\n      state.second_jump = true\n      return", "      state.rise = 2\n      return"]],
  },
  {
    mistake: "the 15th coin also gives a life after the last one is lost",
    caughtBy: "every 15th coin gives a life back",
    phaser: [["state.lives > 0 && state.lives < 3", "state.lives < 3"]],
    smolcade: [["state.lives > 0 and state.lives < 3", "state.lives < 3"]],
  },
  {
    mistake: "things disappear before they have left the view",
    caughtBy: "draws the runner, the ground and all things in their places",
    phaser: [["for (const t of this.things) g.fillStyle", "for (const t of this.things) if (t.col > state.distance - 3) g.fillStyle"]],
    smolcade: [["    entities[t.name].x = screen_x(t.col) + 1\n", "    entities[t.name].x = screen_x(t.col) + 1\n    entities[t.name].visible = t.col > state.distance - 3\n"]],
  },
];
