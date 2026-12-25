const FLOORS = [
  {
    map: [
      "########################",
      "#......#.......#.......#",
      "#......#.......#.......#",
      "#..............#.......#",
      "#......#.......#.......#",
      "###.####.......##D######",
      "#......###.#####.......#",
      "#......#.......#.......#",
      "#..............D.......#",
      "#......#.......#......S#",
      "#......#.......#.......#",
      "###.####...N...#.......#",
      "#E.............#.......#",
      "########################",
    ],
    monsters: "r5,8 s9,3 o11,2 s9,12 r12,9 r19,7",
    items: "p2,1 k5,2 i3,7 f12,7 p20,11 w21,2",
  },
  {
    map: [
      "########################",
      "#......#.......#.......#",
      "#......#.......#.......#",
      "#......D...............#",
      "#......#.......#.......#",
      "########.......####.####",
      "#......##.######.......#",
      "#......#.......#.......#",
      "#..............#.......#",
      "#......#..N....D......S#",
      "#......#.......#.......#",
      "#..............#.......#",
      "#......#.......#.......#",
      "########################",
    ],
    monsters: "r18,10 s17,2 r11,3 o4,8 s2,11 o4,2",
    items: "k21,1 p13,1 f9,7 i13,11 g1,1 p2,4",
  },
];
const HEALTH = { r: 3, s: 4, o: 8 };
const SQUARE_COLORS = { "#": 0x5c677d, ".": 0x263238, D: 0x9c6644, S: 0xe0e0e0, E: 0x2a9d8f, N: 0x4a2c40 };
const ITEM_COLORS = { p: 0xff70a6, f: 0xff9f1c, i: 0x90e0ef, k: 0xffd60a, w: 0xadb5bd, g: 0x00f5d4 };
const MONSTER_COLORS = { r: 0xbc8a5f, s: 0x70e000, o: 0xd00000 };
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const parse = (text) => text.split(" ").map((word) => {
  const [col, row] = word.slice(1).split(",").map(Number);
  return { kind: word[0], col, row };
});

class Main extends Phaser.Scene {
  create() {
    this.graphics = this.add.graphics();
    this.info = this.add.text(246, 6, "", { fontSize: "10px", color: "#ffffff" });
    this.pressed = [];
    const names = { UP: "up", DOWN: "down", LEFT: "left", RIGHT: "right", SPACE: "a", X: "b" };
    for (const [key, name] of Object.entries(names)) {
      this.input.keyboard.addKey(key).on("down", () => this.pressed.push(name));
    }
    this.newGame();
    this.publish();
  }

  newGame() {
    this.floors = FLOORS.map((floor) => ({
      map: floor.map.map((row) => [...row]),
      monsters: parse(floor.monsters).map((m) => ({ ...m, health: HEALTH[m.kind], direction: 1, awake: false })),
      items: parse(floor.items),
      seen: floor.map.map((row) => Array(row.length).fill(false)),
    }));
    this.col = 1;
    this.row = 12;
    Object.assign(state, {
      turns: 0, floor: 1, health: 20, strength: 2, poison: 0, ice: 0, keys: 0, bag: "", gem: false, destroyed: 0, over: false, won: false,
    });
    this.look();
  }

  get here() {
    return this.floors[state.floor - 1];
  }

  monsterAt(col, row) {
    return this.here.monsters.find((m) => m.col === col && m.row === row);
  }

  itemAt(col, row) {
    return this.here.items.find((i) => i.col === col && i.row === row);
  }

  isPlayer(col, row) {
    return this.col === col && this.row === row;
  }

  look() {
    this.here.seen.forEach((line, row) => line.forEach((_, col) => {
      if (Math.abs(col - this.col) <= 3 && Math.abs(row - this.row) <= 2) line[col] = true;
    }));
  }

  hurtPlayer(amount) {
    state.health = Math.max(0, state.health - amount);
    if (state.health === 0) state.over = true;
  }

  hurtMonster(monster, amount) {
    monster.health -= amount;
    monster.awake = true;
    if (monster.health > 0) return;
    const { col, row } = monster;
    this.here.monsters = this.here.monsters.filter((m) => m !== monster);
    state.destroyed++;
    if (monster.kind === "o") this.here.items.push({ kind: "k", col, row });
    else if (state.destroyed % 3 === 0 && this.here.items.length < 8) this.here.items.push({ kind: "p", col, row });
  }

  // One press during a game
  turn(button) {
    const floor = state.floor;
    if (button === "b") {
      if (state.bag === "") return;
      this.useItem();
    } else if (button !== "a") {
      if (!this.go(button)) return;
    }
    state.turns++;
    if (state.won) return;

    if (state.poison > 0) {
      state.poison--;
      this.hurtPlayer(1);
    } else if (state.turns % 10 === 0) {
      state.health = Math.min(20, state.health + 1);
    }
    if (state.over) return;

    if (state.floor === floor) {
      if (state.ice > 0) {
        state.ice--;
      } else {
        for (const monster of this.here.monsters) {
          this.actMonster(monster);
          if (state.over) return;
        }
        this.nest();
      }
    }
    this.look();
  }

  useItem() {
    const kind = state.bag[0];
    state.bag = state.bag.slice(1);
    if (kind === "p") {
      state.health = Math.min(20, state.health + 8);
      state.poison = 0;
    } else if (kind === "i") {
      state.ice = 4;
    } else {
      for (const m of [...this.here.monsters]) {
        if (Math.abs(m.col - this.col) <= 2 && Math.abs(m.row - this.row) <= 2) this.hurtMonster(m, 3);
      }
    }
  }

  // Returns false if nothing happens
  go(button) {
    const col = this.col + (button === "right") - (button === "left");
    const row = this.row + (button === "down") - (button === "up");
    const square = this.here.map[row][col];
    if (square === "#") return false;
    if (square === "D") {
      if (state.keys === 0) return false;
      state.keys--;
      this.here.map[row][col] = ".";
      return true;
    }
    const monster = this.monsterAt(col, row);
    if (monster) {
      this.hurtMonster(monster, state.strength);
      return true;
    }
    this.col = col;
    this.row = row;
    this.pickUp(this.itemAt(col, row));
    if (square === "E" && state.gem) state.won = true;
    if (square === "S") state.floor = 3 - state.floor; // the stairs are in the same square on both floors
    return true;
  }

  pickUp(item) {
    if (!item) return;
    if (item.kind === "k") {
      state.keys++;
    } else if (item.kind === "w") {
      state.strength++;
    } else if (item.kind === "g") {
      state.gem = true;
      for (const floor of this.floors) for (const m of floor.monsters) m.awake = true;
    } else {
      if (state.bag.length >= 3) return;
      state.bag += item.kind;
    }
    this.here.items = this.here.items.filter((i) => i !== item);
  }

  moveMonster(monster, dCol, dRow) {
    const col = monster.col + dCol, row = monster.row + dRow;
    if ((dCol === 0 && dRow === 0) || !".N".includes(this.here.map[row][col])) return false;
    if (this.monsterAt(col, row) || this.itemAt(col, row) || this.isPlayer(col, row)) return false;
    monster.col = col;
    monster.row = row;
    return true;
  }

  actMonster(monster) {
    const dCol = this.col - monster.col, dRow = this.row - monster.row;
    const distance = Math.abs(dCol) + Math.abs(dRow);
    if (monster.kind === "o") {
      if (distance <= 4) monster.awake = true;
      if (!monster.awake || state.turns % 2 === 1) return;
    }
    if (distance === 1) {
      this.hurtPlayer(monster.kind === "o" ? 3 : 1);
      if (monster.kind === "s" && !state.over) state.poison = 4;
      return;
    }
    if (monster.kind === "s") {
      if (!this.moveMonster(monster, monster.direction, 0)) monster.direction = -monster.direction;
      return;
    }
    if (monster.kind === "r" && distance > 6) return;
    const across = () => this.moveMonster(monster, Math.sign(dCol), 0);
    const along = () => this.moveMonster(monster, 0, Math.sign(dRow));
    if (Math.abs(dCol) >= Math.abs(dRow)) across() || along();
    else along() || across();
  }

  nest() {
    if (state.turns % 12 !== 0 || this.here.monsters.length >= 8) return;
    const row = this.here.map.findIndex((line) => line.includes("N"));
    const col = this.here.map[row].indexOf("N");
    if (this.monsterAt(col, row) || this.itemAt(col, row) || this.isPlayer(col, row)) return;
    this.here.monsters.push({ kind: "r", col, row, health: HEALTH.r, direction: 1, awake: false });
  }

  publish() {
    const { map, monsters, items, seen } = this.here;
    const letter = (m) => (m.kind === "o" && !m.awake ? "z" : m.kind);
    const doors = [];
    map.forEach((line, row) => line.forEach((square, col) => {
      if (square === "D") doors.push(col + "," + row);
    }));
    const left = clamp(this.col - 7, 0, 9), top = clamp(this.row - 4, 0, 5);
    state.player = [this.col, this.row];
    state.monsters = monsters.map((m) => `${letter(m)}${m.col},${m.row}:${m.health}`).join(" ");
    state.items = items.map((i) => `${i.kind}${i.col},${i.row}`).join(" ");
    state.doors = doors.join(" ");
    state.seen = seen.map((line) => line.map((s) => (s ? "x" : ".")).join(""));
    state.view = [left, top];

    const g = this.graphics.clear();
    for (let row = top; row < top + 9; row++) {
      for (let col = left; col < left + 15; col++) {
        if (!seen[row][col]) continue;
        const x = 16 * (col - left), y = 16 * (row - top);
        g.fillStyle(SQUARE_COLORS[map[row][col]]).fillRect(x, y, 16, 16);
        const item = this.itemAt(col, row), monster = this.monsterAt(col, row);
        if (item) g.fillStyle(ITEM_COLORS[item.kind]).fillRect(x + 4, y + 4, 8, 8);
        if (monster) g.fillStyle(MONSTER_COLORS[monster.kind]).fillRect(x + 2, y + 2, 12, 12);
        if (this.isPlayer(col, row)) g.fillStyle(0xffffff).fillRect(x + 2, y + 2, 12, 12);
      }
    }
    this.info.setText(`FLOOR ${state.floor}\nHEALTH ${state.health}\nKEYS ${state.keys}\nBAG ${state.bag}\n${state.gem ? "GEM" : ""}`);
  }

  update() {
    for (const button of this.pressed.splice(0)) {
      if (!state.over && !state.won) this.turn(button);
      else if (button === "a") this.newGame();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
