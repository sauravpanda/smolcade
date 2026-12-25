// Small changes to the correct solution, made in both engines, see ../broken.mjs.
export default [
  {
    mistake: "a vegetable that has just turned into a weed takes water at once",
    caughtBy: "lets weeds spread and take water",
    phaser: [[' && this.beds[k].born < state.steps', ""]],
    smolcade: [['other.name == "weed" and other.born < state.steps', 'other.name == "weed"']],
  },
  {
    mistake: "a new weed already gets older in the step in which it appears",
    caughtBy: "lets weeds spread and take water",
    phaser: [[' || bed.born === state.steps', ""]],
    smolcade: [['bed.name == "weed" and bed.born < state.steps', 'bed.name == "weed"']],
  },
  {
    mistake: "a vegetable keeps the water that is left when it gets ripe",
    caughtBy: "plants for money, waters and sells",
    phaser: [["          bed.ripe = true;\n          bed.water = 0;", "          bed.ripe = true;"]],
    smolcade: [["        bed.ripe = true\n        bed.water = 0", "        bed.ripe = true"]],
  },
  {
    mistake: "the price falls before it is paid",
    caughtBy: "lets prices fall with every sale and rise in the evening",
    phaser: [["    state.money += state.prices[i] * (favourite ? 2 : 1);\n    state.prices[i] = Math.max(1, state.prices[i] - KINDS[name].falls);", "    state.prices[i] = Math.max(1, state.prices[i] - KINDS[name].falls);\n    state.money += state.prices[i] * (favourite ? 2 : 1);"]],
    smolcade: [["  local price = state.prices[kind.index]\n", "  local price = math.max(1, state.prices[kind.index] - kind.falls)\n"], ["= math.max(1, price - kind.falls)", "= price"]],
  },
  {
    mistake: "of two equally near vegetables, animals take the one with the highest number",
    caughtBy: "lets mice walk to the nearest ripe vegetable and eat it in three bites",
    phaser: [["if (far < least)", "if (far <= least)"]],
    smolcade: [["if far < least", "if far <= least"]],
  },
  {
    mistake: "a boar destroys only ripe vegetables on its way",
    caughtBy: "lets boars destroy vegetables they walk over, but not weeds",
    phaser: [['if (animal.boar && this.beds[n] && this.beds[n].name !== "weed")', "if (animal.boar && this.beds[n]?.ripe)"]],
    smolcade: [["if animal.boar and KINDS[state.garden[n].name] then", "if animal.boar and state.garden[n].ripe then"]],
  },
  {
    mistake: "with exactly the rent, the game is over",
    caughtBy: "takes the rent, and is over when there is too little money",
    phaser: [["if (state.money < rent)", "if (rent > 0 && state.money <= rent)"]],
    smolcade: [["if state.money < rent then", "if rent > 0 and state.money <= rent then"]],
  },
  {
    mistake: "an animal that was chased away stays in the picture",
    caughtBy: "draws the tools, what is in the beds, and the animals",
    phaser: [["    animal.view.destroy();\n    this.animals.splice", "    this.animals.splice"]],
    smolcade: [["        remove_animal(animal)\n        table.remove", "        table.remove"]],
  },
  {
    mistake: "animals that could not come are counted too",
    caughtBy: "chases the first of several animals, and never has more than four",
    phaser: [["if (now % 10 === 0 && this.animals.length < 4) this.addAnimal();", "if (now % 10 === 0) {\n      if (this.animals.length < 4) this.addAnimal();\n      else this.came++;\n    }"]],
    smolcade: [["  if state.steps % 10 ~= 0 or #state.animal_list >= 4 then return end", "  if state.steps % 10 ~= 0 then return end\n  if #state.animal_list >= 4 then\n    state.came = state.came + 1\n    return\n  end"]],
  },
  {
    mistake: "a boar also destroys weeds",
    caughtBy: "lets boars destroy vegetables they walk over, but not weeds",
    phaser: [["if (animal.boar && this.beds[n] && this.beds[n].name !== \"weed\")", "if (animal.boar)"]],
    smolcade: [["if animal.boar and KINDS[state.garden[n].name] then", "if animal.boar then"]],
  },
  {
    mistake: "a touch that began while the game was over counts in the new game",
    caughtBy: "takes the rent, and is over when there is too little money",
    phaser: [["    this.pointerWasDown = pointer.isDown;\n", ""], ["      if (touched) this.touch(pointer.x, pointer.y);\n", "      if (touched) this.touch(pointer.x, pointer.y);\n      this.pointerWasDown = pointer.isDown;\n"]],
    smolcade: [["  state.touching = x ~= nil\n", ""], ["    if started then touch(x, y) end\n", "    if started then touch(x, y) end\n    state.touching = x ~= nil\n"]],
  },
];
