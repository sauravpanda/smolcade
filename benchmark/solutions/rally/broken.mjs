// Mistakes that a check must notice, see prove.mjs.
export default [
  {
    mistake: "a weaver that was stopped does not change lanes",
    caughtBy: "moves the traffic, which waits and changes lanes",
    smolcade: [["    if vehicle_at(row, column) then break end\n    if car_at", "    if vehicle_at(row, column) then return end\n    if car_at"]],
    phaser: [["        if (this.vehicleAt(row, column)) break;\n", "        if (this.vehicleAt(row, column)) {\n          crashed = null;\n          break;\n        }\n"],
      ['else if (vehicle.kind === "w" && state.steps % 3 === 0)', 'else if (crashed !== null && vehicle.kind === "w" && state.steps % 3 === 0)']],
  },
  {
    mistake: "a car pushed ahead does not look for another vehicle",
    caughtBy: "pushes vehicles ahead and destroys them",
    smolcade: [["    if ahead then\n", "    if false then\n"]],
    phaser: [["      if (next) {\n", "      if (false) {\n"]],
  },
  {
    mistake: "a small car in the outermost lane cannot be pushed off the road",
    caughtBy: "pushes vehicles aside, and off the road",
    smolcade: [["    remove_thing(vehicle)\n    state.score = state.score + 20\n    return true\n", "    return false\n"]],
    phaser: [["      this.removeThing(vehicle);\n      state.score += 20;\n      return true;\n", "      return false;\n"]],
  },
  {
    mistake: "the safe time does not hold against trucks and cars ahead",
    caughtBy: "is safe for a while after a crash",
    smolcade: [["    local vehicle = state.safe == 0 and vehicle_at(state.row, state.column)", "    local vehicle = vehicle_at(state.row, state.column)"]],
    phaser: [["      const vehicle = state.safe > 0 ? undefined : this.vehicleAt(state.row, state.column);", "      const vehicle = this.vehicleAt(state.row, state.column);"]],
  },
  {
    mistake: "a jump is one row too short",
    caughtBy: "slides on oil, and jumps from ramps",
    smolcade: [["state.air = 9", "state.air = 8"]],
    phaser: [["state.air = 9;", "state.air = 8;"]],
  },
  {
    mistake: "the count for the police does not start again when the speed drops",
    caughtBy: "follows every rule in a long game",
    smolcade: [["fast_steps + 1 or 0", "fast_steps + 1 or fast_steps"]],
    phaser: [["this.fastSteps + 1 : 0;", "this.fastSteps + 1 : this.fastSteps;"]],
  },
  {
    mistake: "a new game goes on with the numbers of the last one",
    caughtBy: "is over after three crashes, and b starts everything again",
    smolcade: [["local police, fast_steps, next_number, next_row, slide_side", "local police, fast_steps, next_row, slide_side\nlocal next_number = 9"], ["  fast_steps = 0\n  next_number = 9\n", "  fast_steps = 0\n"]],
    phaser: [["    this.nextNumber = 9;\n", "    this.nextNumber ??= 9;\n"]],
  },
  {
    mistake: "the car looks the same in the air",
    caughtBy: "draws everything where it is",
    smolcade: [['state.air > 0 and "#ffd60a" or "#ffffff"', '"#ffffff"']],
    phaser: [["state.air > 0 ? 0xffd60a : 0xffffff", "0xffffff"]],
  },
  {
    mistake: "the police car stays on the screen after it is gone",
    caughtBy: "draws everything where it is",
    smolcade: [["place(police_view, police.row, police.column) else police_view.visible = false end", "place(police_view, police.row, police.column) end"]],
    phaser: [["    else this.policeView.setVisible(false);\n", ""]],
  },
  {
    mistake: "a thing on the road also works when the car moves onto it sideways",
    caughtBy: "slides on oil, and jumps from ramps",
    smolcade: [["  if vehicle and not push_aside(vehicle, side) then return end\n  state.column = column\nend\n\nlocal function meet", "  if vehicle and not push_aside(vehicle, side) then return end\n  state.column = column\n  state.moved_aside = true\nend\n\nlocal function meet"],
      ["local function drive()\n", "local function drive()\n  if state.moved_aside then touch_ground() end\n  state.moved_aside = false\n"]],
    phaser: [["    if (vehicle && !this.pushAside(vehicle, side)) return;\n    state.column = column;\n", "    if (vehicle && !this.pushAside(vehicle, side)) return;\n    state.column = column;\n    this.touchGround();\n"]],
  },
];
