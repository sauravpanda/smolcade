// Mistakes that a check must notice, see prove.mjs.
export default [
  {
    mistake: "a push that was broken off goes on later",
    caughtBy: "digs, collects and pushes boulders in two steps",
    smolcade: [["if count ~= 1 then return end", "if count ~= 1 then leaning = leaned return end"]],
    phaser: [["if (held.filter(Boolean).length !== 1) return;", "if (held.filter(Boolean).length !== 1) { this.leaning = leaning; return; }"]],
  },
  {
    mistake: "stones roll off to the right first",
    caughtBy: "lets stones fall, roll off to the left first, and crush a moth",
    smolcade: [["for side = -1, 1, 2 do", "for side = 1, -1, -2 do"]],
    phaser: [["for (const side of [-1, 1]) {", "for (const side of [1, -1]) {"]],
  },
  {
    mistake: "fire of a moth goes out without leaving gems",
    caughtBy: "explodes a moth beside the player, and starts a new try",
    smolcade: [['fire.of_moth and "*" or "."', '"."']],
    phaser: [['fire.ofMoth ? "*" : "."', '"."']],
  },
  {
    mistake: "a monster in an explosion burns without exploding",
    caughtBy: "passes explosions on, and gives gems where a moth took part",
    smolcade: [["      explode(other[1], other[2])\n", "      burn(other[1], other[2], of_moth)\n"]],
    phaser: [["            waiting.push({ col: c, row: r });\n            continue;\n", ""]],
  },
  {
    mistake: "slime turns into boulders at 31 squares instead of 30",
    caughtBy: "lets slime out, which sets off a fly and turns into boulders",
    smolcade: [["if #slime + 1 >= 30 then", "if #slime + 1 > 30 then"]],
    phaser: [["if (slime.length + 1 >= 30) {", "if (slime.length + 1 > 30) {"]],
  },
  {
    mistake: "the time runs on while there is no player",
    caughtBy: "explodes a moth beside the player, and starts a new try",
    smolcade: [["    if player then\n      state.time = state.time - 1\n      if state.time == 0 then", "    state.time = state.time - 1\n    if player then\n      if state.time == 0 then"]],
    phaser: [["      if (this.player) {\n        state.time--;\n", "      state.time--;\n      if (this.player) {\n"]],
  },
  {
    mistake: "a stone at rest crushes the player below it",
    caughtBy: "follows every rule in long games, part 1",
    smolcade: [['if stone.falling and (below.kind == "P" or is_monster(below)) then', 'if below.kind == "P" or (stone.falling and is_monster(below)) then']],
    phaser: [['if (stone.falling && (below.kind === "P" || isMonster(below))) {', 'if (below.kind === "P" || (stone.falling && isMonster(below))) {']],
  },
  {
    mistake: "the exit looks the same when it is open",
    caughtBy: "draws everything, in the part of the cave that the view shows",
    smolcade: [['["E"] = { 18, 18, "#57e389" }', '["E"] = { 16, 16, "#5a3d8a" }']],
    phaser: [['"E": [18, 18, 0x57e389]', '"E": [16, 16, 0x5a3d8a]']],
  },
  {
    mistake: "a boulder that is still falling can be pushed",
    caughtBy: "digs, collects and pushes boulders in two steps",
    smolcade: [['target.kind == "o" and not target.falling and', 'target.kind == "o" and']],
    phaser: [['target.kind === "o" && !target.falling &&', 'target.kind === "o" &&']],
  },
  {
    mistake: "fire keeps its age when another explosion covers it",
    caughtBy: "passes explosions on, and gives gems where a moth took part",
    smolcade: [["  fire.since = state.steps\n", '  fire.since = old.kind == "+" and old.since or state.steps\n']],
    phaser: [["{ since: state.steps, ofMoth", '{ since: thing.kind === "+" ? thing.since : state.steps, ofMoth']],
  },
  {
    mistake: "the open exit burns",
    caughtBy: "turns closed in slime into gems, and ends a try when the time is up",
    smolcade: [[' and thing.kind ~= "c" and thing.kind ~= "E" then', ' and thing.kind ~= "c" then']],
    phaser: [[' || thing.kind === "c" || thing.kind === "E") continue;', ' || thing.kind === "c") continue;']],
  },
];
