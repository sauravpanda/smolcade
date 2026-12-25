export default [
  {
    mistake: "a floor comes back although a creature is in its square",
    caughtBy: "crumbles floors, which come back when nothing is in the way",
    phaser: [["this.crates.some((c) => same(c, floor)) || this.creatureAt(floor);", "this.crates.some((c) => same(c, floor));"]],
    smolcade: [["at(state.crate_list, f.col, f.row) or creature_at(f.col, f.row)", "at(state.crate_list, f.col, f.row)"]],
  },
  {
    mistake: "holding a jumps again and again",
    caughtBy: "runs, jumps, falls and bumps the head",
    phaser: [["const jump = held && !this.aWasHeld;", "const jump = held;"]],
    smolcade: [["local fresh = held and not state.a_before", "local fresh = held"]],
  },
  {
    mistake: "crates can be pushed from the air",
    caughtBy: "pushes crates, which fall, crush walkers and cover spikes",
    phaser: [["if (this.solid(under(this.player)) && !this.solid(behind)", "if (!this.solid(behind)"]],
    smolcade: [["elseif crate and solid(state.column, row + 1) and", "elseif crate and"]],
  },
  {
    mistake: "the gem of a stomped creature stays until it is taken",
    caughtBy: "lets a dropped gem disappear, and a new walker of the nest hurt the player",
    phaser: [["this.dropped = this.dropped.filter((d) => now < d.since + 15);", ""]],
    smolcade: [["if state.steps < d.since + 15 then kept[#kept + 1] = d end", "kept[#kept + 1] = d"]],
  },
  {
    mistake: "the nest counts all walkers, not only its own",
    caughtBy: "has a nest with two walkers at most, and flyers that drop stones",
    phaser: [["this.walkers.filter((w) => w.fromNest).length", "this.walkers.length"]],
    smolcade: [["if w.from_nest then count = count + 1 end", "count = count + 1"]],
  },
  {
    mistake: "creatures also move when they are out of the view",
    caughtBy: "has a nest with two walkers at most, and flyers that drop stones",
    phaser: [["this.walkers.forEach((w) => this.seen(w) && this.walk(w));", "this.walkers.forEach((w) => this.walk(w));"]],
    smolcade: [["do if in_view(w.col) then walk(w) end end", "do walk(w) end"]],
  },
  {
    mistake: "a crate that falls on the player does no harm",
    caughtBy: "puts the cave back after a crate has hurt the player, but not what was taken",
    phaser: [["if (same(crate, this.player)) this.hurt = true;", ""]],
    smolcade: [["if player_at(c) then state.hurt = true end", ""]],
  },
  {
    mistake: "a gem that was taken is still drawn",
    caughtBy: "draws everything, and nothing that is gone",
    phaser: [["draw(this.gemsLeft, 0x00f5d4, 8);", "draw(find(\"o\"), 0x00f5d4, 8);"]],
    smolcade: [["paint(state.gem_list, \"gem\", 8, 8)", "paint(find(\"o\"), \"gem\", 8, 8)"]],
  },
  {
    mistake: "a stomp does not take the gem or key that lies in the square",
    caughtBy: "stomps a flyer",
    phaser: [["    this.take(square);\n    if (!creatures) return true;", "    if (!creatures) {\n      this.take(square);\n      return true;\n    }"]],
    smolcade: [["  take(col, row)\n  if not creatures then return true end", "  if not creatures then\n    take(col, row)\n    return true\n  end"]],
  },
  {
    mistake: "a pressed in the step of a hurt from the side counts as a new press in the next step",
    caughtBy: "is won at the exit, and starts again from the beginning",
    phaser: [["    this.aWasHeld = held;\n    if (this.hurt) return;", "    if (this.hurt) return;\n    this.aWasHeld = held;"]],
    smolcade: [["  state.a_before = held\n  if state.hurt then return end", "  if state.hurt then return end\n  state.a_before = held"]],
  },
  {
    mistake: "a new game does not forget that a was held at the end of the last one",
    caughtBy: "is over without lives, and stays over if b was already down",
    phaser: [["    this.ticks = 0;\n    this.aWasHeld = false;", "    this.ticks = 0;"]],
    smolcade: [["  state.over, state.won, state.hurt, state.a_before = false, false, false, false", "  state.over, state.won, state.hurt = false, false, false\n  state.a_before = state.a_before or false"]],
  },
];
