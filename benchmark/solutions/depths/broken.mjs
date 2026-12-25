export default [
  {
    mistake: "walking into a wall takes a turn",
    caughtBy: "takes one turn for each press, and none for a press that does nothing",
    phaser: [["if (square === \"#\") return false;", "if (square === \"#\") return true;"]],
    smolcade: [["if square == \"#\" then return false end", "if square == \"#\" then return true end"]],
  },
  {
    mistake: "a rat with equal differences goes up or down first",
    caughtBy: "rats come, bite and are fought",
    phaser: [["if (Math.abs(dCol) >= Math.abs(dRow))", "if (Math.abs(dCol) > Math.abs(dRow))"]],
    smolcade: [["if math.abs(dcol) >= math.abs(drow) then", "if math.abs(dcol) > math.abs(drow) then"]],
  },
  {
    mistake: "a snake that turns around moves in the same turn",
    caughtBy: "snakes go to and fro and poison, and a potion helps",
    phaser: [["monster.direction = -monster.direction;", "{ monster.direction = -monster.direction; this.moveMonster(monster, monster.direction, 0); }"]],
    smolcade: [["then monster.direction = -monster.direction end", "then monster.direction = -monster.direction move_monster(monster, monster.direction, 0) end"]],
  },
  {
    mistake: "an ogre falls asleep again when the player is far away",
    caughtBy: "ogres sleep, wake up, act in every second turn and leave a key",
    phaser: [["if (distance <= 4) monster.awake = true;", "if (!state.gem) monster.awake = distance <= 4;"]],
    smolcade: [["if distance <= 4 then monster.awake = true end", "if not state.gem then monster.awake = distance <= 4 end"]],
  },
  {
    mistake: "an ogre that loses health goes on sleeping",
    caughtBy: "a sleeping ogre wakes up when it loses health",
    phaser: [["    monster.awake = true;\n    if (monster.health > 0) return;", "    if (monster.health > 0) return;"]],
    smolcade: [["  monster.awake = true\n  if monster.health > 0 then return end", "  if monster.health > 0 then return end"]],
  },
  {
    mistake: "ice does not stop the nest",
    caughtBy: "fire burns, and ice stops the others",
    phaser: [["        state.ice--;", "        state.ice--;\n        this.nest();"]],
    smolcade: [["      state.ice = state.ice - 1", "      state.ice = state.ice - 1\n      nest()"]],
  },
  {
    mistake: "an item is lost when the bag is full",
    caughtBy: "a full bag takes nothing more, and gives the oldest item first",
    phaser: [["      if (state.bag.length >= 3) return;\n      state.bag += item.kind;", "      if (state.bag.length < 3) state.bag += item.kind;"]],
    smolcade: [["    if #state.bag >= 3 then return end\n    state.bag = state.bag .. item.kind", "    if #state.bag < 3 then state.bag = state.bag .. item.kind end"]],
  },
  {
    mistake: "the monsters on the new floor act in the turn in which the player comes",
    caughtBy: "is won by bringing the gem back through both floors",
    phaser: [["if (state.floor === floor) {", "if (floor) {"]],
    smolcade: [["if state.floor == floor then", "if floor then"]],
  },
  {
    mistake: "monsters are also drawn on squares that were not seen",
    caughtBy: "draws what was seen, and nothing else",
    phaser: [["if (!seen[row][col]) continue;", "if (!seen[row][col] && !this.monsterAt(col, row)) continue;"]],
    smolcade: [["thing.visible = seen and (is_player(col, row) or item ~= nil or monster ~= nil)", "thing.visible = monster ~= nil or seen and (is_player(col, row) or item ~= nil)"]],
  },
  {
    mistake: "the gem wakes only the ogres of the floor it is on",
    caughtBy: "is won by bringing the gem back through both floors",
    phaser: [["for (const floor of this.floors) for (const m of floor.monsters) m.awake = true;", "for (const m of this.here.monsters) m.awake = true;"]],
    smolcade: [["for _, floor in ipairs(state.floors) do\n      for", "for _, floor in ipairs({ here() }) do\n      for"]],
  },
  {
    mistake: "squares are still seen after a monster has killed the player",
    caughtBy: "can end by poison or by a bite, and then nothing more happens",
    phaser: [["          if (state.over) return;\n        }\n        this.nest();", "          if (state.over) return this.look();\n        }\n        this.nest();"]],
    smolcade: [["        act(monster)\n        if state.over then return end", "        act(monster)\n        if state.over then return look() end"]],
  },
  {
    mistake: "a potion is left however many items there are",
    caughtBy: "the nest makes rats, and every third monster leaves a potion",
    phaser: [["state.destroyed % 3 === 0 && this.here.items.length < 8", "state.destroyed % 3 === 0"]],
    smolcade: [["state.destroyed % 3 == 0 and #items < 8", "state.destroyed % 3 == 0"]],
  },
];
