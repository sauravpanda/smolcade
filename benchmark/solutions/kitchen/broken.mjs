export default [
  {
    mistake: "the tomato is chopped although the hand is full", caughtBy: "chops only while the hand is empty",
    phaser: [["if (this.board !== null && this.board < 5 && !this.hand) this.board++;", "if (this.board !== null && this.board < 5) this.board++;"]],
    smolcade: [['if game.board and game.board < 5 and state.hand == "" then', "if game.board and game.board < 5 then"]],
  },
  {
    mistake: "food burns one step too late", caughtBy: "cooks and burns food, and smoke makes customers angry",
    phaser: [['if (time >= burnt) return "x";', 'if (time > burnt) return "x";']],
    smolcade: [['if pan.time >= rule.burnt then return "x" end', 'if pan.time > rule.burnt then return "x" end']],
  },
  {
    mistake: "an angry customer only makes the later seats angry", caughtBy: "is lost with 3 lost customers, and a starts a new game",
    phaser: [["for (const other of this.seats) if (other?.dish)", "for (const other of this.seats.slice(i)) if (other?.dish)"]],
    smolcade: [["for _, other in ipairs(seats) do\n    if other and other.dish then", "for k, other in ipairs(seats) do\n    if k > i and other and other.dish then"]],
  },
  {
    mistake: "the parts must be put on the plate in the order of the table", caughtBy: "is won when all customers are served",
    phaser: [['if ([...this.hand.slice(5)].sort().join("") === dish.parts) {',
      'if (this.hand.slice(5) === { toast: "bT", eggroll: "bE", salad: "TT", burger: "bMT", feast: "bMET" }[seat.dish]) {']],
    smolcade: [["if sorted(state.hand:sub(6)) == dish.parts then",
      'if state.hand:sub(6) == ({ toast = "bT", eggroll = "bE", salad = "TT", burger = "bMT", feast = "bMET" })[seat.dish] then']],
  },
  {
    mistake: "the streak goes up only after the points were counted", caughtBy: "is won when all customers are served",
    phaser: [["Math.min(3, state.streak)", "Math.min(3, state.streak - 1)"]],
    smolcade: [["math.min(3, state.streak)", "math.min(3, state.streak - 1)"]],
  },
  {
    mistake: "a refused dish does not end the streak", caughtBy: "refuses wrong dishes",
    phaser: [["seat.patience = Math.max(1, seat.patience - 10);\n      state.streak = 0;", "seat.patience = Math.max(1, seat.patience - 10);"]],
    smolcade: [["seat.patience = math.max(1, seat.patience - 10)\n    state.streak = 0", "seat.patience = math.max(1, seat.patience - 10)"]],
  },
  {
    mistake: "the belt list goes on in a new game where it was", caughtBy: "is lost with 3 lost customers, and a starts a new game",
    phaser: [["this.beltNext = 0;", "this.beltNext ??= 0;"]],
    smolcade: [["belt_next = 1,", "belt_next = state.steps_before,"], ["local function new_game()\n", "state.steps_before = 1\nlocal function new_game()\n"],
      ["game.belt_next = game.belt_next % #BELT_LIST + 1", "game.belt_next = game.belt_next % #BELT_LIST + 1\n    state.steps_before = game.belt_next"]],
  },
  {
    mistake: "burnt food looks like cooked food", caughtBy: "draws every place as it is",
    phaser: [['color: food === "x" ? COLORS.x : food === pan.kind', "color: food === pan.kind"]],
    smolcade: [['not pan and EMPTY or food == "x" and COLORS.x\n', "not pan and EMPTY\n"]],
  },
  {
    mistake: "touches still work after the end of a game", caughtBy: "is lost with 3 lost customers, and a starts a new game",
    phaser: [["      if (state.over || state.won) return;\n", ""]],
    smolcade: [["    if started then touch(x, y) end\n", ""], ["  state.touching = x ~= nil\n", "  state.touching = x ~= nil\n  if started then touch(x, y) end\n"]],
  },
  {
    mistake: "a dish is accepted whatever the number of equal parts", caughtBy: "refuses wrong dishes",
    phaser: [['if ([...this.hand.slice(5)].sort().join("") === dish.parts) {', 'if ([...new Set(this.hand.slice(5))].sort().join("") === [...new Set(dish.parts)].join("")) {']],
    smolcade: [["local function touch_seat(i)\n", 'local function kinds(parts)\n  return (sorted(parts):gsub("b+", "b"):gsub("M+", "M"):gsub("E+", "E"):gsub("T+", "T"))\nend\n\nlocal function touch_seat(i)\n'],
      ["if sorted(state.hand:sub(6)) == dish.parts then", "if kinds(state.hand:sub(6)) == kinds(dish.parts) then"]],
  },
];
