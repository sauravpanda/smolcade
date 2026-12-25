export default [
  {
    mistake: "a dot is hit by the newest burst instead of the oldest",
    caughtBy: "lets the oldest burst hit first, and bursts before sparks",
    phaser: [["bursts.find((burst) => near", "bursts.findLast((burst) => near"]],
    smolcade: [["    for _, burst in ipairs(old_bursts) do\n      if near", "    for i = #old_bursts, 1, -1 do\n      local burst = old_bursts[i]\n      if near"]],
  },
  {
    mistake: "bursts that appear while dots are hit already hit the dots after them",
    caughtBy: "lets nothing be hit by a burst in the step in which a hit made it",
    phaser: [["const bursts = [...this.bursts];", "const bursts = { find: (f) => this.bursts.find(f) };"]],
    smolcade: [["for _, burst in ipairs(old_bursts) do", "for _, burst in ipairs(bursts) do"]],
  },
  {
    mistake: "timers run after the hits, so the burst of a lit dot hits one step late",
    caughtBy: "lights a delayed dot, which bursts later and hits at once",
    phaser: [["    // What appears from here on hits nothing before the next step.\n    const bursts = [...this.bursts];", "    const bursts = this.bursts.filter((burst) => burst.stage > 0);"]],
    smolcade: [["      if near(burst, dot,", "      if burst.stage > 1 and near(burst, dot,"]],
  },
  {
    mistake: "a spark flies on after it hit a dot",
    caughtBy: "splits a splitter into sparks that fly, fall and hit",
    phaser: [["        sparks = sparks.filter((spark) => spark !== hitter);\n        this.keep(\"sparks\", (spark) => spark !== hitter);\n", ""]],
    smolcade: [["        table.remove(old_sparks, i)\n        sparks = keep(sparks, function(other) return other ~= spark end)\n        return spark", "        return i and spark"]],
  },
  {
    mistake: "a spark is used up by a dot that cannot be hit",
    caughtBy: "follows every rule in long games with random touches",
    phaser: [["      if (dot.timer > 0) continue;", "      if (dot.timer > 0) {\n        const lost = sparks.find((spark) => near(spark, dot, 7));\n        if (lost) this.keep(\"sparks\", (spark) => spark !== lost);\n        sparks = sparks.filter((spark) => spark !== lost);\n        continue;\n      }"]],
    smolcade: [["    if dot.timer == 0 then\n      local hitter", "    if dot.timer > 0 then\n      for i, spark in ipairs(old_sparks) do\n        if near(spark, dot, 7) then\n          table.remove(old_sparks, i)\n          sparks = keep(sparks, function(other) return other ~= spark end)\n          break\n        end\n      end\n    else\n      local hitter"]],
  },
  {
    mistake: "every long chain gives one more touch, not only the first in a level",
    caughtBy: "gives one more touch in a level for a chain of 5",
    phaser: [["      this.extraGiven = true;\n", ""]],
    smolcade: [["    extra_given = true\n", ""]],
  },
  {
    mistake: "a level ends as soon as the goal is reached",
    caughtBy: "goes through three levels, and is won",
    phaser: [["    if (this.bursts.length > 0 ||", "    if (state.count < this.rules.goal && this.bursts.length > 0 ||"]],
    smolcade: [["  if #bursts > 0 or #sparks > 0 then return end\n  for _, dot in ipairs(dots) do\n    if dot.kind == \"l\" then return end", "  local done = state.count >= LEVELS[state.level].goal\n  if not done and (#bursts > 0 or #sparks > 0) then return end\n  for _, dot in ipairs(dots) do\n    if not done and dot.kind == \"l\" then return end"]],
  },
  {
    mistake: "the clock also runs while things are bursting",
    caughtBy: "makes a burst where the field is touched, which grows, shrinks and sets off dots",
    phaser: [["some((dot) => dot.kind === \"l\")) return;", "some((dot) => dot.kind === \"l\")) {\n      state.clock--;\n      return;\n    }"]],
    smolcade: [["  if #bursts > 0 or #sparks > 0 then return end", "  if #bursts > 0 or #sparks > 0 then\n    state.clock = state.clock - 1\n    return\n  end"]],
  },
  {
    mistake: "dots that are set off stay on the screen",
    caughtBy: "draws every kind in its own colour and size, and removes what is gone",
    phaser: [["      thing.view.destroy();\n      return false;", "      if (name !== \"dots\") thing.view.destroy();\n      return false;"]],
    smolcade: [["  dots = keep(dots, function(other) return other ~= dot end)", "  local left = {}\n  for _, other in ipairs(dots) do\n    if other ~= dot then left[#left + 1] = other end\n  end\n  dots = left"]],
  },
  {
    mistake: "a dot is hit by the newest spark instead of the oldest",
    caughtBy: "splits a splitter into sparks that fly, fall and hit",
    phaser: [["sparks.find((spark) => near", "sparks.findLast((spark) => near"]],
    smolcade: [["for i, spark in ipairs(old_sparks) do\n", "for i = #old_sparks, 1, -1 do\n      local spark = old_sparks[i]\n"]],
  },
  {
    mistake: "one spark hits several dots in one step",
    caughtBy: "splits a splitter into sparks that fly, fall and hit",
    phaser: [["        sparks = sparks.filter((spark) => spark !== hitter);\n", ""]],
    smolcade: [["        table.remove(old_sparks, i)\n", ""]],
  },
];
