const WIDTH = 320, HEIGHT = 160, TOP = 20;
const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const ROCKS = {
  big: { size: 28, color: 0x8d99ae, points: 20 },
  middle: { size: 18, color: 0xc9ada7, points: 50 },
  small: { size: 10, color: 0xf2e9e4, points: 100 },
  iron: { size: 18, color: 0xb5651d, points: 150 },
};
const SHIP = 12, SHOT = 6, VISITOR = 14, CAPSULE = 10;
const WAVES = [
  [["big", 40, 30, 2, 1], ["big", 280, 130, -1, -2]],
  [["big", 30, 120, 2, -1], ["big", 290, 40, -2, 1], ["big", 160, 10, 1, 2], ["iron", 60, 20, 1, 1]],
  [["big", 20, 20, 2, 2], ["big", 300, 20, -2, 1], ["big", 20, 140, 1, -2], ["big", 300, 140, -2, -2], ["iron", 160, 5, 0, 2], ["iron", 10, 80, 2, 0]],
];

const wrap = (value, size) => ((value % size) + size) % size;
const limit = (value, most) => Math.max(-most, Math.min(most, value));
// The shorter way between two places on a line whose ends are joined
const distance = (a, b, size) => Math.min(Math.abs(a - b), size - Math.abs(a - b));
const touch = (a, sizeA, b, sizeB) =>
  distance(a.x, b.x, WIDTH) < (sizeA + sizeB) / 2 && distance(a.y, b.y, HEIGHT) < (sizeA + sizeB) / 2;
const move = (thing) => {
  thing.x = wrap(thing.x + thing.sx, WIDTH);
  thing.y = wrap(thing.y + thing.sy, HEIGHT);
};

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", left: "LEFT", right: "RIGHT", a: "SPACE", b: "X" });
    this.pen = this.add.graphics();
    this.info = this.add.text(4, 4, "", { fontSize: "10px", color: "#ffffff" });
    this.bWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    Object.assign(state, {
      steps: 0, score: 0, lives: 3, jumps: 3, wave: 0, destroyed: 0, safe: 20, triple: 0, pause: 0, shield: false, over: false, won: false,
    });
    this.ship = { x: 160, y: 80, sx: 0, sy: 0, dir: 0 };
    this.turned = false;
    this.bHeld = true;
    this.firedAt = -10;
    this.jumpNumber = 5;
    this.shots = [];
    this.bullets = [];
    this.capsules = [];
    this.capsuleCount = 0;
    this.visitor = null;
    this.visitorCount = 0;
    this.quiet = 0;
    this.nextWave();
  }

  nextWave() {
    this.rocks = WAVES[state.wave].map(([kind, x, y, sx, sy]) => ({ kind, x, y, sx, sy, strength: 3, born: 0 }));
    state.wave++;
  }

  addPoints(points) {
    const before = Math.floor(state.score / 2000);
    state.score += points;
    state.lives += Math.floor(state.score / 2000) - before;
  }

  step() {
    const paused = state.pause > 0;
    state.steps++;
    if (state.safe > 0) state.safe--;
    if (state.triple > 0) state.triple--;
    this.capsules = this.capsules.filter((c) => state.steps < c.born + 120);

    this.moveShip();
    this.shots = this.fly(this.shots, 12);
    this.bullets = this.fly(this.bullets, 20);
    this.rocks.forEach(move);
    this.updateVisitor(paused);
    if (this.keys.a.isDown && state.steps - this.firedAt > 2 && this.shots.length <= 3) this.fire();
    this.shots = this.shots.filter((shot) => !this.shotHits(shot));
    this.bullets = this.bullets.filter((bullet) => !this.hitsRock(bullet, false));
    this.takeCapsules();
    if (state.safe === 0 && this.isTouched()) this.harm();
    this.endStep();
  }

  moveShip() {
    const { ship, keys } = this;
    const turn = (keys.right.isDown ? 1 : 0) - (keys.left.isDown ? 1 : 0);
    this.turned = turn !== 0 && !this.turned;
    if (this.turned) ship.dir = wrap(ship.dir + turn, 8);

    if (keys.up.isDown) {
      ship.sx = limit(ship.sx + DIRS[ship.dir][0], 5);
      ship.sy = limit(ship.sy + DIRS[ship.dir][1], 5);
    } else if (state.steps % 4 === 0) {
      ship.sx -= Math.sign(ship.sx);
      ship.sy -= Math.sign(ship.sy);
    }

    const jump = keys.b.isDown && !this.bHeld && state.jumps > 0;
    this.bHeld = keys.b.isDown;
    if (!jump) return move(ship);
    state.jumps--;
    this.jumpNumber = (this.jumpNumber * 13 + 7) % 64;
    Object.assign(ship, { x: this.jumpNumber * 5, y: (this.jumpNumber * 37) % 160, sx: 0, sy: 0 });
    state.safe = Math.max(state.safe, 8);
  }

  // Moves shots or bullets, and drops those that have made all their moves
  fly(list, moves) {
    const left = list.filter((shot) => shot.moves < moves);
    for (const shot of left) {
      shot.moves++;
      move(shot);
    }
    return left;
  }

  updateVisitor(paused) {
    if (!this.visitor) {
      if (!paused) this.quiet++;
      if (this.quiet === 90) {
        this.quiet = 0;
        this.visitorCount++;
        this.visitor = this.visitorCount % 2 === 1 ? { x: 0, y: 30, sx: 4, moves: 0 } : { x: 319, y: 100, sx: -4, moves: 0 };
      }
      return;
    }
    const v = this.visitor;
    v.x += v.sx;
    if (v.x < 0 || v.x >= WIDTH) {
      this.visitor = null;
      return;
    }
    v.moves++;
    const part = Math.floor((v.moves - 1) / 10) % 4;
    if (part === 1) v.y += 3;
    if (part === 3) v.y -= 3;
    if (v.moves % 12 === 0) {
      const [sx, sy] = this.aim(this.ship.x - v.x, this.ship.y - v.y);
      this.bullets.push({ x: v.x, y: v.y, sx: 5 * sx, sy: 5 * sy, moves: 0 });
    }
  }

  aim(dx, dy) {
    if (dx === 0 && dy === 0) return [0, 1];
    if (Math.abs(dx) > 2 * Math.abs(dy)) return [Math.sign(dx), 0];
    if (Math.abs(dy) > 2 * Math.abs(dx)) return [0, Math.sign(dy)];
    return [Math.sign(dx), Math.sign(dy)];
  }

  fire() {
    const { ship } = this;
    const turns = state.triple > 0 ? [0, -1, 1] : [0];
    for (const turn of turns) {
      const [dx, dy] = DIRS[wrap(ship.dir + turn, 8)];
      this.shots.push({
        x: wrap(ship.x + 8 * dx, WIDTH), y: wrap(ship.y + 8 * dy, HEIGHT), sx: ship.sx + 8 * dx, sy: ship.sy + 8 * dy, moves: 0,
      });
    }
    this.firedAt = state.steps;
  }

  shotHits(shot) {
    if (this.hitsRock(shot, true)) return true;
    if (!this.visitor || !touch(shot, SHOT, this.visitor, VISITOR)) return false;
    this.visitor = null;
    this.addPoints(200);
    return true;
  }

  // Rocks that appeared in this step are not there yet for shots and bullets
  hitsRock(shot, byShip) {
    const rock = this.rocks.find((r) => r.born < state.steps && touch(shot, SHOT, r, ROCKS[r.kind].size));
    if (!rock) return false;
    if (rock.kind === "iron" && --rock.strength > 0) {
      rock.sx = limit(rock.sx + Math.sign(shot.sx), 3);
      rock.sy = limit(rock.sy + Math.sign(shot.sy), 3);
      return true;
    }
    this.rocks = this.rocks.filter((r) => r !== rock);
    const { x, y, sx, sy } = rock;
    const add = (kind, sx, sy) => this.rocks.push({ kind, x, y, sx, sy, strength: 0, born: state.steps });
    if (rock.kind === "big") {
      add("middle", -sy, sx);
      add("middle", sy, -sx);
    } else if (rock.kind === "middle") {
      add("small", sx + sy, sy - sx);
      add("small", sx - sy, sy + sx);
    }
    if (byShip) this.reward(rock);
    return true;
  }

  reward(rock) {
    this.addPoints(ROCKS[rock.kind].points);
    state.destroyed++;
    if (state.destroyed % 4 !== 0) return;
    if (this.capsules.length === 2) this.capsules.shift();
    this.capsules.push({ kind: this.capsuleCount % 2 === 0 ? "S" : "T", x: rock.x, y: rock.y, born: state.steps });
    this.capsuleCount++;
  }

  takeCapsules() {
    this.capsules = this.capsules.filter((capsule) => {
      if (!touch(capsule, CAPSULE, this.ship, SHIP)) return true;
      if (capsule.kind === "T") state.triple = 60;
      else if (state.shield) this.addPoints(100);
      else state.shield = true;
      return false;
    });
  }

  isTouched() {
    const { ship, visitor } = this;
    return this.rocks.some((r) => touch(r, ROCKS[r.kind].size, ship, SHIP))
      || this.bullets.some((b) => touch(b, SHOT, ship, SHIP))
      || (visitor !== null && touch(visitor, VISITOR, ship, SHIP));
  }

  harm() {
    this.bullets = [];
    if (state.shield) {
      state.shield = false;
      state.safe = 15;
      return;
    }
    state.lives--;
    state.triple = 0;
    state.safe = 30;
    this.ship = { x: 160, y: 80, sx: 0, sy: 0, dir: 0 };
  }

  endStep() {
    if (state.lives === 0) {
      state.over = true;
    } else if (this.rocks.length === 0 && state.wave === 3) {
      state.won = true;
    } else if (this.rocks.length === 0 && state.pause === 0) {
      state.pause = 20;
    } else if (state.pause > 0) {
      state.pause--;
      if (state.pause === 0) {
        this.nextWave();
        state.jumps++;
        state.safe = Math.max(state.safe, 20);
      }
    }
  }

  publish() {
    const text = (list, name = () => "") => list.map((o) => `${name(o)}${o.x},${o.y}`).join(" ");
    const { ship } = this;
    state.ship = [ship.x, ship.y, ship.sx, ship.sy, ship.dir];
    state.rocks = text(this.rocks, (r) => (r.kind === "iron" ? r.strength : r.kind[0].toUpperCase()) + ":");
    state.shots = text(this.shots);
    state.bullets = text(this.bullets);
    state.capsules = text(this.capsules, (c) => c.kind + ":");
    state.visitor = this.visitor ? text([this.visitor]) : "";
    this.draw();
  }

  draw() {
    const { pen, ship } = this;
    const square = (o, size, color) => pen.fillStyle(color).fillRect(o.x - size / 2, TOP + o.y - size / 2, size, size);
    pen.clear();
    for (const rock of this.rocks) square(rock, ROCKS[rock.kind].size, ROCKS[rock.kind].color);
    for (const capsule of this.capsules) square(capsule, CAPSULE, capsule.kind === "S" ? 0x4cc9f0 : 0xf72585);
    if (this.visitor) square(this.visitor, VISITOR, 0x80ed99);
    for (const shot of this.shots) square(shot, SHOT, 0xffff66);
    for (const bullet of this.bullets) square(bullet, SHOT, 0xff4d4d);
    square(ship, SHIP, state.shield ? 0x4895ef : 0xffffff);
    const [dx, dy] = DIRS[ship.dir];
    square({ x: ship.x + 4 * dx, y: ship.y + 4 * dy }, 4, 0xff9f1c);
    this.info.setText(`SCORE ${state.score}  LIVES ${state.lives}  JUMPS ${state.jumps}  WAVE ${state.wave}`);
  }

  update() {
    const bPressed = this.keys.b.isDown && !this.bWasDown;
    this.bWasDown = this.keys.b.isDown;
    if (state.over || state.won) {
      if (bPressed) this.newGame();
    } else if (++this.ticks % 6 === 0) {
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
