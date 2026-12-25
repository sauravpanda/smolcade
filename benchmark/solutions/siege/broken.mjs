export default [
  {
    mistake: "a shot hits the attacker that came first, not the nearest one",
    caughtBy: "follows every rule in long games with random touches",
    phaser: [["if (!target || attacker.x < target.x) target = attacker;", "if (!target) target = attacker;"]],
    smolcade: [["and (not target or attacker.x < target.x) then", "and not target then"]],
  },
  {
    mistake: "a producer goes on counting while a piece lies in its square",
    caughtBy: "lets a producer wait while any piece lies in its square, and first picks that up",
    phaser: [["    if (this.pieces[square] > 0) return;\n", ""]],
    smolcade: [["producer.letter == \"p\" and piece_timers[i] == 0 then", "producer.letter == \"p\" then"]],
  },
  {
    mistake: "a jumper stays a jumper after its jump",
    caughtBy: "lets jumpers jump once, and arms mines that destroy everything near them",
    phaser: [["      attacker.letter = \"w\";\n", ""]],
    smolcade: [["    attacker.letter = \"w\"\n", ""]],
  },
  {
    mistake: "a jumper also jumps over an armed mine",
    caughtBy: "eats defenders, and a guard destroys everything in its lane",
    phaser: [["} else if (defender.letter === \"a\") {", "} else if (defender.letter === \"a\" && attacker.letter !== \"j\") {"]],
    smolcade: [["elseif defender.letter == \"a\" then", "elseif defender.letter == \"a\" and attacker.letter ~= \"j\" then"]],
  },
  {
    mistake: "a guard destroys only the attacker that reached it",
    caughtBy: "eats defenders, and a guard destroys everything in its lane",
    phaser: [["this.destroy(this.attackers.filter((other) => other.lane === lane));", "this.destroy([attacker]);"]],
    smolcade: [["destroy(function(other) return other.lane == lane end)", "destroy(function(other) return other == attacker end)"]],
  },
  {
    mistake: "a shooter's timer only runs while there is an attacker in its lane",
    caughtBy: "shoots at attackers in its lane, and destroys them",
    phaser: [["    if (shooter.timer > 0) shooter.timer--;\n", "    if (!this.attackers.some((attacker) => attacker.lane === lane)) return;\n    if (shooter.timer > 0) shooter.timer--;\n"]],
    smolcade: [["if shooter.timer > 0 then", "if shooter.timer > 0 and sees_attacker(lane, 0) then"]],
  },
  {
    mistake: "used up guards do not come back in a new game",
    caughtBy: "is over when an attacker gets through a lane without a guard, also while a is held",
    phaser: [["guards: [1, 1, 1, 1, 1],", "guards: state.guards ?? [1, 1, 1, 1, 1],"]],
    smolcade: [["state.guards = { 1, 1, 1, 1, 1 }", "state.guards = rawget(state, \"guards\") or { 1, 1, 1, 1, 1 }"]],
  },
  {
    mistake: "an armed mine looks like one that is not armed",
    caughtBy: "draws everything in its own colour, place and size, and removes what is gone",
    phaser: [["m: 0x6c757d, a: 0xff4d4d", "m: 0x6c757d, a: 0x6c757d"]],
    smolcade: [["m = \"#6c757d\", a = \"#ff4d4d\"", "m = \"#6c757d\", a = \"#6c757d\""]],
  },
  {
    mistake: "a mine does not reach attackers that are exactly 30 away",
    caughtBy: "holds out for three waves, and is won",
    phaser: [["middleOf(column)) <= 30", "middleOf(column)) < 30"]],
    smolcade: [["math.abs(other.x - middle) <= 30", "math.abs(other.x - middle) < 30"]],
  },
  {
    mistake: "a producer waits only for its own pieces, not for one that fell",
    caughtBy: "lets a producer wait while any piece lies in its square, and first picks that up",
    phaser: [["if (this.pieces[square] > 0) return;", "if (this.pieces[square] > 0 && producer.own) return;"], ["    this.addPiece(square);", "    producer.own = this.pieces[square] === 0;\n    this.addPiece(square);"]],
    smolcade: [["producer.letter == \"p\" and piece_timers[i] == 0 then", "producer.letter == \"p\" and not (producer.own and piece_timers[i] > 0) then"], ["        add_piece(i)\n", "        producer.own = piece_timers[i] == 0\n        add_piece(i)\n"]],
  },
];
