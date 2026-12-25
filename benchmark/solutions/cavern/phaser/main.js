const MAP = `
################################################################
#...............................................#......o.....#.#
#.......oC...........o..F..........oo........K..#......#..F..#.#
#......###...o............................o.###.#......#o...o#.#
#..........................o....................#....C.#..o..#.#
#.S.oo....W......C.......P....N..==..==.........D.P..C.#.K.W.DX#
#############^^#####^^^#####=###^^^^^^^^########################
################################################################`.trim().split("\n");
const COLS = 64, ROWS = 8, SEEN = 16;

/** The squares of a letter in the map, column by column. */
function find(letter) {
  const list = [];
  for (let col = 0; col < COLS; col++) {
    for (let row = 0; row < ROWS; row++) if (MAP[row][col] === letter) list.push({ col, row });
  }
  return list;
}
const CHECKPOINTS = find("P");
const NEST = find("N")[0];
const same = (a, b) => a.col === b.col && a.row === b.row;
const under = ({ col, row }) => ({ col, row: row + 1 });
const letter = ({ col, row }) => MAP[row][col];
const text = (list) => list.map((o) => o.col + "," + o.row).join(" ");

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.pen = this.add.graphics();
    this.label = this.add.text(4, 3, "", { fontSize: "12px", color: "#ffffff" });
    this.bWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    this.aWasHeld = false;
    this.gemsLeft = find("o");
    this.keysLeft = find("K");
    this.doors = find("D");
    Object.assign(state, { steps: 0, lives: 3, score: 0, gems: 0, keys: 0, view: 0, checkpoint: 0, over: false, won: false });
    this.putBack();
  }

  putBack() {
    const from = state.checkpoint ? CHECKPOINTS[state.checkpoint - 1] : find("S")[0];
    this.player = { ...from };
    this.speed = 0;
    this.crates = find("C");
    this.walkers = find("W").map((w) => ({ ...w, dir: -1 }));
    this.flyers = find("F").map((f) => ({ ...f, dir: -1, home: f.col }));
    this.floors = find("=").map((f) => ({ ...f, began: null, gone: false }));
    this.stones = [];
    this.dropped = [];
  }

  solid(square) {
    return letter(square) === "#" || this.doors.some((d) => same(d, square)) || this.crates.some((c) => same(c, square))
      || this.floors.some((f) => !f.gone && same(f, square));
  }

  seen(thing) {
    return thing.col >= state.view && thing.col < state.view + SEEN;
  }

  creatureAt(square) {
    return this.walkers.some((w) => same(w, square)) || this.flyers.some((f) => same(f, square));
  }

  /** Removes the creatures in a square and returns how many there were. */
  destroyAt(square) {
    const before = this.walkers.length + this.flyers.length;
    this.walkers = this.walkers.filter((w) => !same(w, square));
    this.flyers = this.flyers.filter((f) => !same(f, square));
    return before - this.walkers.length - this.flyers.length;
  }

  /** The player comes to a square. Returns false if the move ends there. */
  enter(square, fromAbove) {
    this.player = square;
    if (this.stones.some((s) => same(s, square))) {
      this.stones = this.stones.filter((s) => !same(s, square));
      this.hurt = true;
    }
    if (letter(square) === "^") this.hurt = true;
    if (this.hurt) return false;
    const creatures = this.creatureAt(square);
    if (creatures && !fromAbove) {
      this.hurt = true;
      return false;
    }
    this.take(square);
    if (!creatures) return true;
    for (let n = this.destroyAt(square); n > 0; n--) {
      state.score += 20;
      this.dropped.push({ ...square, since: state.steps });
    }
    this.speed = -3;
    return false;
  }

  take(square) {
    const elsewhere = (o) => !same(o, square);
    const before = this.gemsLeft.length + this.dropped.length;
    this.gemsLeft = this.gemsLeft.filter(elsewhere);
    this.dropped = this.dropped.filter(elsewhere);
    for (let n = before - this.gemsLeft.length - this.dropped.length; n > 0; n--) {
      state.score += 10;
      state.gems++;
      if (state.gems % 8 === 0) state.lives++;
    }
    if (this.keysLeft.some((k) => same(k, square))) state.keys++;
    this.keysLeft = this.keysLeft.filter(elsewhere);
    const checkpoint = CHECKPOINTS.findIndex((c) => same(c, square));
    if (checkpoint >= 0) state.checkpoint = checkpoint + 1;
  }

  step() {
    state.steps++;
    this.hurt = false;
    this.moveTimers();
    this.moveSideways();
    this.moveUpAndDown();
    this.moveCrates();
    this.moveStones();
    this.walkers.forEach((w) => this.seen(w) && this.walk(w));
    this.flyers.forEach((f) => this.seen(f) && this.fly(f));
    this.openNest();

    if (this.hurt) {
      state.lives--;
      if (state.lives === 0) state.over = true;
      else this.putBack();
    } else if (letter(this.player) === "X" && state.gems >= 10) {
      state.won = true;
      state.score += 50 * state.lives;
    }
    const { col } = this.player;
    state.view = Phaser.Math.Clamp(Phaser.Math.Clamp(state.view, col - 9, col - 6), 0, COLS - SEEN);
  }

  moveTimers() {
    const now = state.steps;
    this.dropped = this.dropped.filter((d) => now < d.since + 15);
    for (const floor of this.floors) {
      if (floor.began === null) continue;
      if (now === floor.began + 4) floor.gone = true;
      const busy = same(floor, this.player) || this.crates.some((c) => same(c, floor)) || this.creatureAt(floor);
      if (now >= floor.began + 19 && !busy) {
        floor.gone = false;
        floor.began = null;
      }
    }
  }

  moveSideways() {
    const dir = (this.keys.right.isDown ? 1 : 0) - (this.keys.left.isDown ? 1 : 0);
    if (dir === 0) return;
    const next = { col: this.player.col + dir, row: this.player.row };
    const door = this.doors.find((d) => same(d, next));
    const crate = this.crates.find((c) => same(c, next));
    if (door && state.keys > 0) {
      state.keys--;
      this.doors = this.doors.filter((d) => d !== door);
    } else if (crate) {
      const behind = { col: next.col + dir, row: next.row };
      if (this.solid(under(this.player)) && !this.solid(behind) && !this.creatureAt(behind)) crate.col += dir;
    }
    if (!this.solid(next)) this.enter(next, false);
  }

  moveUpAndDown() {
    const held = this.keys.a.isDown;
    const jump = held && !this.aWasHeld;
    this.aWasHeld = held;
    if (this.hurt) return;
    if (this.speed >= 0 && this.solid(under(this.player))) this.speed = jump ? -2 : 0;
    else this.speed = Math.min(this.speed + 1, 2);

    const dir = Math.sign(this.speed);
    for (let n = Math.abs(this.speed); n > 0; n--) {
      const next = { col: this.player.col, row: this.player.row + dir };
      if (this.solid(next)) {
        this.speed = 0;
        break;
      }
      if (!this.enter(next, dir > 0)) break;
    }
    if (this.hurt) return;
    const floor = this.floors.find((f) => same(f, under(this.player)));
    if (floor && floor.began === null) floor.began = state.steps;
  }

  moveCrates() {
    for (const crate of [...this.crates].sort((a, b) => b.row - a.row)) {
      if (this.solid(under(crate))) continue;
      crate.row++;
      if (same(crate, this.player)) this.hurt = true;
      state.score += 50 * this.destroyAt(crate);
    }
  }

  moveStones() {
    this.stones = this.stones.filter((stone) => {
      for (let i = 0; i < 2; i++) {
        stone.row++;
        if (this.solid(stone)) return false;
        if (same(stone, this.player)) {
          this.hurt = true;
          return false;
        }
      }
      return true;
    });
  }

  walk(walker) {
    if (!this.solid(under(walker))) {
      walker.row++;
    } else if (state.steps % 2 === 0) {
      const next = { col: walker.col + walker.dir, row: walker.row };
      if (this.solid(next) || !this.solid(under(next))) walker.dir = -walker.dir;
      else walker.col = next.col;
    }
    if (same(walker, this.player)) this.hurt = true;
  }

  fly(flyer) {
    const next = { col: flyer.col + flyer.dir, row: flyer.row };
    if (this.solid(next) || Math.abs(next.col - flyer.home) > 4) flyer.dir = -flyer.dir;
    else flyer.col = next.col;
    if (same(flyer, this.player)) this.hurt = true;

    const near = this.player.row > flyer.row && Math.abs(this.player.col - flyer.col) <= 3;
    if (state.steps % 8 !== 0 || !near || this.solid(under(flyer))) return;
    if (same(under(flyer), this.player)) this.hurt = true;
    else this.stones.push(under(flyer));
  }

  openNest() {
    if (state.steps % 20 !== 0 || !this.seen(NEST)) return;
    if (this.walkers.filter((w) => w.fromNest).length >= 2) return;
    this.walkers.push({ ...NEST, dir: -1, fromNest: true });
    if (same(NEST, this.player)) this.hurt = true;
  }

  publish() {
    Object.assign(state, {
      column: this.player.col, row: this.player.row, speed: this.speed, doors: this.doors.length,
      crates: text(this.crates), walkers: text(this.walkers), flyers: text(this.flyers), stones: text(this.stones), dropped: text(this.dropped),
      gone: text(this.floors.filter((f) => f.gone).sort((a, b) => a.began - b.began)),
    });
    this.pen.clear();
    const draw = (list, color, w, h = w) => {
      this.pen.fillStyle(color);
      for (const o of list) {
        if (this.seen(o)) this.pen.fillRect((o.col - state.view) * 20 + (20 - w) / 2, 20 + o.row * 20 + (20 - h) / 2, w, h);
      }
    };
    draw(find("#"), 0x5c677d, 20);
    draw(find("^"), 0xe63946, 18, 8);
    draw(this.floors.filter((f) => !f.gone), 0xa98467, 20, 14);
    draw(this.doors, 0x9d4edd, 14, 20);
    draw(find("X"), 0x80ed99, 14, 20);
    draw(find("N"), 0x6a994e, 18, 12);
    draw(CHECKPOINTS, 0x48bfe3, 8, 18);
    draw(CHECKPOINTS.slice(state.checkpoint - 1, state.checkpoint), 0xffffff, 8, 18);
    draw(this.gemsLeft, 0x00f5d4, 8);
    draw(this.dropped, 0x00f5d4, 8);
    draw(this.keysLeft, 0xffd60a, 12, 8);
    draw(this.crates, 0xbc6c25, 18);
    draw(this.walkers, 0xff5d8f, 14, 12);
    draw(this.flyers, 0xf8961e, 16, 8);
    draw(this.stones, 0xced4da, 10);
    draw([this.player], 0xffff66, 12, 16);
    this.label.setText(`LIVES ${state.lives}  SCORE ${state.score}  GEMS ${state.gems}  KEYS ${state.keys}`);
  }

  update() {
    const bPressed = this.keys.b.isDown && !this.bWasDown;
    this.bWasDown = this.keys.b.isDown;
    if (state.over || state.won) {
      if (!bPressed) return;
      this.newGame();
    } else if (++this.ticks % 8 === 0) {
      this.step();
    } else return;
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
