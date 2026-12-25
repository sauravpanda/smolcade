// Small changes to the correct solution, made in both engines, see ../broken.mjs.
export default [
  {
    mistake: "aimed bullets follow the ship instead of keeping their direction",
    caughtBy: "moves every kind of enemy along its path, and lets them shoot",
    phaser: [["      bullet.col += bullet.dir;", "      if (bullet.dir) bullet.dir = this.aim(bullet.col);\n      bullet.col += bullet.dir;"]],
    smolcade: [["      bullet.col = bullet.col + bullet.dir\n", "      if bullet.dir ~= 0 then bullet.dir = aim(bullet.col) end\n      bullet.col = bullet.col + bullet.dir\n"]],
  },
  {
    mistake: "a squad also leaves something behind when a member flew away",
    caughtBy: "leaves something behind only when a whole squad was destroyed",
    phaser: [["enemy.row >= ROWS) this.remove(this.enemies, enemy);", "enemy.row >= ROWS) {\n      this.remove(this.enemies, enemy);\n      if (enemy.squad !== null) this.squadsLeft[enemy.squad]--;\n    }"]],
    smolcade: [["enemy.row >= ROWS then remove_thing(state.enemy_list, enemy) end", "enemy.row >= ROWS then\n    remove_thing(state.enemy_list, enemy)\n    if enemy.squad > 0 then state.squad_left[enemy.squad] = state.squad_left[enemy.squad] - 1 end\n  end"]],
  },
  {
    mistake: "something left behind can be taken in the step in which it appears",
    caughtBy: "leaves something behind only when a whole squad was destroyed",
    phaser: [["!this.withShip(drop) || drop.born === state.steps", "!this.withShip(drop)"]],
    smolcade: [["with_ship(drop) and drop.born < state.steps", "with_ship(drop)"]],
  },
  {
    mistake: "the hit that a shield takes removes all bullets",
    caughtBy: "loses only the shield when it has one",
    phaser: [["      state.safe = 4;", "      state.safe = 4;\n      this.clearBullets();"]],
    smolcade: [["    state.safe = 4\n", "    state.safe = 4\n    clear(state.bullet_list)\n"]],
  },
  {
    mistake: "looks for the end of the game before giving the extra life",
    caughtBy: "gives one more life for 300 points, even when none is left",
    phaser: [["    if (state.score >= 300 && !this.extraLife) {", "    if (state.lives > 0 && state.score >= 300 && !this.extraLife) {"]],
    smolcade: [["if state.score >= 300 and not", "if state.lives > 0 and state.score >= 300 and not"]],
  },
  {
    mistake: "the boss gets older while guard is above 0",
    caughtBy: "is won when the boss is destroyed after three phases, and a starts again",
    phaser: [["    if (enemy.kind === \"X\" && state.guard > 0) return;\n    enemy.age++;", "    enemy.age++;\n    if (enemy.kind === \"X\" && state.guard > 0) return;"]],
    smolcade: [["  if enemy.kind == \"X\" and state.guard > 0 then return end\n  enemy.age = enemy.age + 1\n", "  enemy.age = enemy.age + 1\n  if enemy.kind == \"X\" and state.guard > 0 then return end\n"]],
  },
  {
    mistake: "a second game gives no extra life",
    caughtBy: "is won when the boss is destroyed after three phases, and a starts again",
    phaser: [["    this.extraLife = false;\n", ""], ["    this.aWasDown = false;\n", "    this.aWasDown = false;\n    this.extraLife = false;\n"]],
    smolcade: [["state.fired, state.b_held, state.extra_life = false, false, false", "state.fired, state.b_held = false, false"], ["new_game()\npublish()\n", "state.extra_life = false\nnew_game()\npublish()\n"]],
  },
  {
    mistake: "bullets that are cleared all at once stay in the picture",
    caughtBy: "draws everything, and removes what is gone",
    phaser: [["for (const bullet of [...this.bullets]) this.remove(this.bullets, bullet);", "this.things = this.things.filter((thing) => !this.bullets.includes(thing));\n    this.bullets = [];"]],
    smolcade: [["  for _, thing in ipairs(copy(list)) do remove_thing(list, thing) end", "  for i = #list, 1, -1 do list[i] = nil end"]],
  },
  {
    mistake: "looks for a won game before it looks for a lost one",
    caughtBy: "is over when the boss and the last life go together, and leaves nothing for the next game",
    phaser: [["    if (state.lives === 0) state.over = true;\n    else if (this.bossDestroyed) state.won = true;", "    if (this.bossDestroyed) state.won = true;\n    else if (state.lives === 0) state.over = true;"]],
    smolcade: [["  if state.lives == 0 then\n    state.over = true\n  elseif state.boss_destroyed then\n    state.won = true", "  if state.boss_destroyed then\n    state.won = true\n  elseif state.lives == 0 then\n    state.over = true"]],
  },
  {
    mistake: "a bullet that was shot in this step stays when a phase begins",
    caughtBy: "is over when the boss and the last life go together, and leaves nothing for the next game",
    phaser: [["    state.guard = 8;\n    this.clearBullets();", "    state.guard = 8;\n    for (const bullet of this.bullets.filter((b) => b.born < state.steps)) this.remove(this.bullets, bullet);"]],
    smolcade: [["  clear(state.bullet_list)\n  state.helpers", "  for _, bullet in ipairs(copy(state.bullet_list)) do\n    if bullet.born < state.steps then remove_thing(state.bullet_list, bullet) end\n  end\n  state.helpers"]],
  },
  {
    mistake: "b in the last step of a game is still remembered in the next game",
    caughtBy: "uses one bomb for each press of b",
    phaser: [["    this.bHeld = false;\n", ""], ["    this.aWasDown = false;\n", "    this.aWasDown = false;\n    this.bHeld = false;\n"]],
    smolcade: [["state.fired, state.b_held, state.extra_life = false, false, false", "state.fired, state.extra_life = false, false"], ["new_game()\npublish()\n", "state.b_held = false\nnew_game()\npublish()\n"]],
  },
];
