export default [
  {
    mistake: "crawlers that come out of a bombed giant are hurt by the same bomb", caughtBy: "uses a bomb for each new press of a",
    phaser: [["for (const m of this.monsters.filter((m) => distance(m, this.player) <= 4)) this.damage(m, 3);",
      "for (let i = 0; i < this.monsters.length;) { const m = this.monsters[i]; if (distance(m, this.player) <= 4) this.damage(m, 3); if (!m.gone) i++; }"]],
    smolcade: [["for _, m in ipairs(near) do damage(m, 3) end", "for _, m in ipairs(near) do damage(m, 3) end\n    for _, m in ipairs(by_distance(player, 4)) do\n      if m.id > newest then damage(m, 3) end\n    end"], ["    local near = {}\n    for _, m in ipairs(game.monsters) do", "    local near, newest = {}, state.made\n    for _, m in ipairs(game.monsters) do"]],
  },
  {
    mistake: "holding a uses one bomb after another", caughtBy: "keeps the second bomb while a stays down",
    phaser: [["if (a && !this.aWasHeld && state.bombs > 0)", "if (a && state.bombs > 0)"]],
    smolcade: [["if a and not game.a_was_held and state.bombs > 0 then", "if a and state.bombs > 0 then"]],
  },
  {
    mistake: "a gem disappears one step too early", caughtBy: "lets gems fly to the player, also in their last step",
    phaser: [["if (distance(gem, this.player) <= this.reach) gem.flying = true;\n", "if (state.steps >= gem.step + 30 && !gem.flying) return false;\n    if (distance(gem, this.player) <= this.reach) gem.flying = true;\n"]],
    smolcade: [["  if distance(gem, game.player) <= game.reach then gem.flying = true end\n", "  if state.steps >= gem.step + 30 and not gem.flying then return false end\n  if distance(gem, game.player) <= game.reach then gem.flying = true end\n"]],
  },
  {
    mistake: "a gem stops flying when the player is out of reach again", caughtBy: "leaves magnets, which pull all gems",
    phaser: [["if (distance(gem, this.player) <= this.reach) gem.flying = true;", "gem.flying = distance(gem, this.player) <= this.reach;"]],
    smolcade: [["if distance(gem, game.player) <= game.reach then gem.flying = true end", "gem.flying = distance(gem, game.player) <= game.reach"]],
  },
  {
    mistake: "a shot disappears together with the monster it is aimed at", caughtBy: "is won after step 200, with many upgrades",
    phaser: [["if (shot.target.gone) shot.target = this.byDistance(shot)[0];", "if (shot.target.gone) return false;"]],
    smolcade: [["if not target then target = by_distance(shot, COLS)[1] end\n    ", ""]],
  },
  {
    mistake: "shots that hit nothing fly for one step too long", caughtBy: "loses shots without a monster, and shots that fly too long",
    phaser: [["return shot.age < 4;", "return shot.age < 5;"]],
    smolcade: [["return shot.age < 4", "return shot.age < 5"]],
  },
  {
    mistake: "crawlers and giants try the row before the column", caughtBy: "is lost by a player who does nothing, and b starts a new game",
    phaser: [["[[dc, dr], [dc, 0], [0, dr]]", "[[dc, dr], [0, dr], [dc, 0]]"]],
    smolcade: [["{ { dc, dr }, { dc, 0 }, { 0, dr } }", "{ { dc, dr }, { 0, dr }, { dc, 0 } }"]],
  },
  {
    mistake: "the reach of the last game is kept in a new game", caughtBy: "is won after step 200, with many upgrades",
    phaser: [["    this.reach = 2;\n", "    this.reach ??= 2;\n"]],
    smolcade: [["reach = 2,", "reach = state.game and state.game.reach or 2,"]],
  },
  {
    mistake: "things that are gone stay on the screen", caughtBy: "draws everything, and nothing that is gone",
    phaser: [["view.setVisible(i < shown.length);", "if (i < shown.length) view.setVisible(true);"]],
    smolcade: [["  remove(entities[name_of(thing)])\n", "  thing.gone = true\n"]],
  },
  {
    mistake: "dying in step 200 counts as a win", caughtBy: "can be lost in step 200, and follows every rule in random games",
    phaser: [["if (state.health === 0) state.over = true;\n    else if (n === LAST_STEP) state.won = true;", "if (n === LAST_STEP) state.won = true;\n    else if (state.health === 0) state.over = true;"]],
    smolcade: [["if state.health == 0 then state.over = true\n  elseif n == LAST_STEP then state.won = true end", "if n == LAST_STEP then state.won = true\n  elseif state.health == 0 then state.over = true end"]],
  },
  {
    mistake: "a press of a without a bomb is remembered while a stays down", caughtBy: "is won after step 200, with many upgrades",
    phaser: [["      state.bombs--;\n", "      state.bombs--;\n      this.aWasHeld = true;\n"], ["this.aWasHeld = a;", "if (!a) this.aWasHeld = false;"]],
    smolcade: [["    state.bombs = state.bombs - 1\n", "    state.bombs = state.bombs - 1\n    game.a_was_held = true\n"], ["game.a_was_held = a\n", "if not a then game.a_was_held = false end\n"]],
  },
];
