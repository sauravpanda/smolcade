const PIECES = [[24, 0], [16, -1], [12, 0], [32, 1], [20, 0], [24, -1], [8, 0], [16, -1], [16, 0], [24, 1]];
const KINDS = ["c", "t", "o", "f", "w", "r", "n", "c"]; // by number mod 8
const LOOKS = { c: [6, 8, 0x4cc9f0], t: [8, 10, 0xff9f1c], w: [6, 8, 0xc77dff], n: [6, 8, 0xef233c], o: [10, 8, 0x111111], f: [6, 8, 0x57e389], r: [10, 6, 0xffee88] };
const LANES = 8, COLUMNS = 32, FINISH = 600, SIZE = 10, CAR_Y = 145;
const VEHICLES = "ctwn";

// The column of lane 0 in every row from 0 on
const leftEdge = [12];
while (leftEdge.length < FINISH + 100) {
  for (const [rows, way] of PIECES) {
    for (let i = 1; i <= rows; i++) leftEdge.push(leftEdge[leftEdge.length - 1] + (i % 4 === 0 ? way : 0));
  }
}
const roadLeft = (row) => leftEdge[Math.max(0, row)];
const columnOf = (thing) => roadLeft(thing.row) + thing.lane;
const isVehicle = (thing) => VEHICLES.includes(thing.kind);

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ up: "UP", down: "DOWN", left: "LEFT", right: "RIGHT", b: "X" });
    this.roadViews = Array.from({ length: 16 }, (_, i) => this.add.rectangle(0, 25 + SIZE * i, LANES * SIZE, SIZE, 0x4a4e58));
    this.policeView = this.add.rectangle(0, 0, 8, 8, 0x3a50ff).setDepth(3);
    this.carView = this.add.rectangle(0, CAR_Y, 8, 8, 0xffffff).setDepth(4);
    this.status = this.add.text(4, 3, "", { fontSize: "11px", color: "#ffffff" }).setDepth(5);
    this.things = [];
    this.bWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    this.things.forEach((thing) => thing.view.destroy());
    this.things = [];
    this.police = null;
    this.fastSteps = 0;
    this.nextNumber = 9;
    this.nextRow = 15;
    this.slideSide = 0;
    Object.assign(state, {
      steps: 0, score: 0, lives: 3, row: 0, column: 15, speed: 0, fuel: 100, time: 60, air: 0, slide: 0, safe: 0, over: false, won: false,
    });
  }

  addThing(kind, row, lane) {
    const [width, height, color] = LOOKS[kind];
    const view = this.add.rectangle(0, 0, width, height, color).setDepth(isVehicle({ kind }) ? 2 : 1);
    this.things.push({ kind, row, lane, side: 1, view });
  }

  removeThing(thing) {
    thing.view.destroy();
    this.things.splice(this.things.indexOf(thing), 1);
  }

  vehicleAt(row, column) {
    return this.things.find((thing) => isVehicle(thing) && thing.row === row && columnOf(thing) === column);
  }

  // Is the car in this square, and can it be touched?
  carAt(row, column) {
    return state.row === row && state.column === column && state.air === 0 && state.safe === 0;
  }

  crash(vehicle) {
    this.removeThing(vehicle);
    state.lives--;
    state.speed = 0;
    state.slide = 0;
    state.safe = 10;
  }

  step() {
    state.steps++;
    if (state.safe > 0) state.safe--;
    this.moveTraffic();
    this.steer();
    this.drive();
    if (state.won) return;
    this.movePolice();
    if (state.speed > 0) state.fuel = Math.max(0, state.fuel - (state.speed >= 4 ? 2 : 1));
    state.time = Math.max(0, state.time - 1);
    this.comeAndGo();
    if (state.lives === 0 || state.time === 0 || (state.fuel === 0 && state.speed === 0)) state.over = true;
  }

  moveTraffic() {
    for (const vehicle of this.things.filter(isVehicle)) {
      const rows = vehicle.kind === "w" ? 2 : vehicle.kind === "t" && state.steps % 2 === 1 ? 0 : 1;
      const way = vehicle.kind === "n" ? -1 : 1;
      let crashed = false;
      for (let i = 0; i < rows; i++) {
        const row = vehicle.row + way, column = roadLeft(row) + vehicle.lane;
        if (this.vehicleAt(row, column)) break;
        if (this.carAt(row, column)) {
          crashed = vehicle.kind === "n";
          break;
        }
        vehicle.row = row;
      }
      if (crashed) this.crash(vehicle);
      else if (vehicle.kind === "w" && state.steps % 3 === 0) this.changeLane(vehicle);
    }
  }

  changeLane(weaver) {
    const lane = weaver.lane + weaver.side, column = columnOf(weaver) + weaver.side;
    if (lane < 0 || lane >= LANES || this.vehicleAt(weaver.row, column) || this.carAt(weaver.row, column)) weaver.side = -weaver.side;
    else weaver.lane = lane;
  }

  steer() {
    const { up, down, left, right } = this.keys;
    const sliding = state.slide > 0;
    if (sliding) state.slide--;
    if (state.air > 0) return;

    let change = 0;
    if (state.fuel === 0) change = -1;
    else if (sliding) change = 0;
    else if (down.isDown) change = -1;
    else if (up.isDown && state.steps % 3 === 0) change = 1;
    state.speed = Phaser.Math.Clamp(state.speed + change, 0, 5);

    const side = sliding ? this.slideSide : (right.isDown ? 1 : 0) - (left.isDown ? 1 : 0);
    const column = state.column + side;
    if (side === 0 || column < 0 || column >= COLUMNS) return;
    const vehicle = state.safe > 0 ? undefined : this.vehicleAt(state.row, column);
    if (vehicle && !this.pushAside(vehicle, side)) return;
    state.column = column;
  }

  // Returns whether the vehicle made room
  pushAside(vehicle, side) {
    if (vehicle.kind === "t" || vehicle.kind === "n") return false;
    const lane = vehicle.lane + side;
    if (lane < 0 || lane >= LANES) {
      this.removeThing(vehicle);
      state.score += 20;
      return true;
    }
    if (this.vehicleAt(vehicle.row, columnOf(vehicle) + side)) return false;
    vehicle.lane = lane;
    return true;
  }

  drive() {
    let rows = state.speed;
    while (rows > 0) {
      rows--;
      state.row++;
      const vehicle = state.safe > 0 ? undefined : this.vehicleAt(state.row, state.column);
      if (state.air > 0) {
        state.air--;
        if (state.air === 0 && vehicle) {
          this.removeThing(vehicle);
          state.score += 50;
        }
      } else if (vehicle) {
        rows = 0;
        this.meet(vehicle);
      }
      if (state.air === 0) this.touchGround();

      if (state.row === FINISH) {
        state.won = true;
        state.score += state.time;
        return;
      }
      if (state.row % 150 === 0) state.time += 40;
    }
    const lane = state.column - roadLeft(state.row);
    if (state.air === 0 && state.speed > 1 && (lane < 0 || lane >= LANES)) state.speed--;
  }

  meet(vehicle) {
    if (vehicle.kind === "t" || vehicle.kind === "n") {
      this.crash(vehicle);
    } else if (state.speed >= 4) {
      this.removeThing(vehicle);
      state.score += 20;
      state.speed -= 2;
    } else {
      state.speed = 1;
      const next = this.things.find((other) => isVehicle(other) && other.row === vehicle.row + 1 && other.lane === vehicle.lane);
      if (next) {
        this.removeThing(vehicle);
        this.removeThing(next);
        state.score += 40;
      } else {
        vehicle.row++;
      }
    }
  }

  touchGround() {
    const thing = this.things.find((t) => !isVehicle(t) && t.row === state.row && columnOf(t) === state.column);
    if (!thing) return;
    if (thing.kind === "f") {
      this.removeThing(thing);
      state.fuel = Math.min(100, state.fuel + 40);
      state.score += 10;
    } else if (thing.kind === "o") {
      state.slide = 4;
      this.slideSide = thing.lane <= 3 ? -1 : 1;
    } else if (state.speed >= 3) {
      state.air = 9;
    }
  }

  movePolice() {
    if (!this.police) {
      this.fastSteps = state.speed === 5 ? this.fastSteps + 1 : 0;
      if (this.fastSteps === 6) {
        this.police = { row: state.row - 4, column: state.column };
        this.fastSteps = 0;
      }
      return;
    }
    const police = this.police;
    police.column += Math.sign(state.column - police.column);
    for (let i = 0; i < 4 && police.row < state.row; i++) {
      police.row++;
      const here = this.things.filter((t) => t.row === police.row && columnOf(t) === police.column);
      const vehicle = here.find(isVehicle);
      if (vehicle || here.some((t) => t.kind === "o")) {
        if (vehicle) this.removeThing(vehicle);
        state.score += 100;
        this.police = null;
        return;
      }
    }
    if (this.carAt(police.row, police.column)) {
      this.police = null;
      state.speed = 0;
      state.time = Math.max(0, state.time - 20);
    } else if (state.row - police.row > 8) {
      this.police = null;
    }
  }

  comeAndGo() {
    for (const thing of [...this.things]) {
      if (thing.row < state.row - 6 || thing.row > state.row + 18) this.removeThing(thing);
    }
    while (this.nextRow <= state.row + 12) {
      const row = this.nextRow, lane = Math.floor(this.nextNumber / 8);
      if (!this.things.some((t) => t.row === row && t.lane === lane)) this.addThing(KINDS[this.nextNumber % 8], row, lane);
      this.nextNumber = (this.nextNumber * 13 + 7) % 64;
      this.nextRow += 4;
    }
  }

  publish() {
    state.things = this.things.map((t) => `${t.kind}:${t.row},${t.lane}`).join(" ");
    state.police = this.police ? `${this.police.row},${this.police.column}` : "";

    const place = (view, row, column) => view.setPosition(column * SIZE + SIZE / 2, CAR_Y - (row - state.row) * SIZE)
      .setVisible(row >= state.row - 3 && row <= state.row + 12);
    this.roadViews.forEach((view, i) => { view.x = (roadLeft(state.row + 12 - i) + LANES / 2) * SIZE; });
    this.things.forEach((t) => place(t.view, t.row, columnOf(t)));
    if (this.police) place(this.policeView, this.police.row, this.police.column);
    else this.policeView.setVisible(false);
    this.carView.x = state.column * SIZE + SIZE / 2;
    this.carView.setFillStyle(state.air > 0 ? 0xffd60a : 0xffffff);
    this.status.setText(`SPEED ${state.speed} FUEL ${state.fuel} TIME ${state.time} SCORE ${state.score} LIVES ${state.lives}`);
  }

  update() {
    const bPressed = this.keys.b.isDown && !this.bWasDown;
    this.bWasDown = this.keys.b.isDown;
    if (state.over || state.won) {
      if (!bPressed) return;
      this.newGame();
    } else {
      this.ticks++;
      if (this.ticks % 8 !== 0) return;
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
