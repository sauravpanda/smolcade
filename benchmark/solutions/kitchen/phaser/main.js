const PLACES = [];
const place = (type, index, x, y, w, h) => PLACES.push({ type, index, x, y, w, h });
[10, 114, 218].forEach((x, i) => place("seat", i, x, 16, 92, 36));
place("board", 0, 10, 60, 40, 40);
[62, 114].forEach((x, i) => place("pan", i, x, 60, 40, 40));
[166, 218].forEach((x, i) => place("plate", i, x, 60, 40, 40));
place("bin", 0, 270, 60, 40, 40);
place("hand", 0, 140, 106, 40, 24);
for (let n = 0; n < 10; n++) place("belt", n, 10 + 30 * n, 138, 30, 30);

const COLORS = {
  b: 0xe9c46a, m: 0xff6b81, e: 0xffffff, t: 0xff2020, M: 0x9c5a2e, E: 0xffe600, T: 0xff9f1c, x: 0x000000, dish: 0x4cc9f0,
};
const EMPTY = 0x33415c;
const DISHES = {
  toast: { parts: "Tb", price: 4, patience: 40 },
  eggroll: { parts: "Eb", price: 5, patience: 40 },
  salad: { parts: "TT", price: 6, patience: 45 },
  burger: { parts: "MTb", price: 8, patience: 55 },
  feast: { parts: "EMTb", price: 12, patience: 70 },
};
const COOKING = { m: { ready: 10, burnt: 20, becomes: "M" }, e: { ready: 6, burnt: 14, becomes: "E" } };
const BELT_LIST = "btm.betbt.mb";
const CUSTOMERS = new Map([
  [2, "toast"], [6, "eggroll"], [18, "burger"], [30, "salad"], [42, "toast"], [54, "feast"],
  [64, "eggroll"], [74, "burger"], [84, "toast"], [92, "feast"], [100, "salad"], [108, "burger"],
]);
const LAST_CUSTOMER = 108;

class Main extends Phaser.Scene {
  create() {
    this.keys = this.input.keyboard.addKeys({ a: "SPACE" });
    this.views = PLACES.map((p) => ({
      place: p,
      box: this.add.rectangle(p.x + p.w / 2, p.y + p.h / 2, p.w - 4, p.h - 4, EMPTY),
      text: this.add.text(p.x + p.w / 2, p.y + p.h / 2, "", { fontSize: "11px", color: "#ffffff", align: "center" }).setOrigin(0.5),
    }));
    this.topText = this.add.text(10, 1, "", { fontSize: "12px", color: "#ffffff" });
    this.input.on("pointerdown", (pointer) => {
      if (state.over || state.won) return;
      const p = PLACES.find((p) => pointer.x >= p.x && pointer.x < p.x + p.w && pointer.y >= p.y && pointer.y < p.y + p.h);
      if (p) this.touch(p);
    });
    this.aWasDown = false;
    this.newGame();
    this.publish();
  }

  newGame() {
    this.ticks = 0;
    Object.assign(state, { steps: 0, points: 0, served: 0, lost: 0, streak: 0, over: false, won: false });
    this.hand = "";
    this.belt = Array(10).fill(".");
    this.beltNext = 0;
    this.board = null; // the work done on the tomato, or null
    this.pans = [null, null];
    this.plates = [{ parts: "", missing: 0 }, { parts: "", missing: 0 }];
    this.seats = [null, null, null];
    this.queue = [];
  }

  // What the food in a pan is now
  foodIn({ kind, time }) {
    const { ready, burnt, becomes } = COOKING[kind];
    if (time >= burnt) return "x";
    return time >= ready ? becomes : kind;
  }

  touch({ type, index }) {
    const isDish = this.hand.startsWith("dish:");
    if (type === "belt" && !this.hand && this.belt[index] !== ".") {
      this.hand = this.belt[index];
      this.belt[index] = ".";
    } else if (type === "board") {
      if (this.board === null && this.hand === "t") {
        this.board = 0;
        this.hand = "";
      } else if (this.board === 5 && !this.hand) {
        this.board = null;
        this.hand = "T";
      }
    } else if (type === "pan") {
      const pan = this.pans[index];
      if (!pan && (this.hand === "m" || this.hand === "e")) {
        this.pans[index] = { kind: this.hand, time: 0 };
        this.hand = "";
      } else if (pan && !this.hand && this.foodIn(pan) !== pan.kind) {
        this.hand = this.foodIn(pan);
        this.pans[index] = null;
      }
    } else if (type === "plate") {
      const plate = this.plates[index];
      if (plate.missing > 0) return;
      if (["b", "M", "E", "T"].includes(this.hand) && plate.parts.length < 4) {
        plate.parts += this.hand;
        this.hand = "";
      } else if (!this.hand && plate.parts) {
        this.hand = "dish:" + plate.parts;
        plate.parts = "";
        plate.missing = 6;
      }
    } else if (type === "bin" && this.hand) {
      this.hand = "";
      state.points = Math.max(0, state.points - 1);
    } else if (type === "seat" && isDish && this.seats[index]?.dish) {
      this.serve(index);
    }
  }

  serve(index) {
    const seat = this.seats[index];
    const dish = DISHES[seat.dish];
    if ([...this.hand.slice(5)].sort().join("") === dish.parts) {
      state.streak++;
      state.points += dish.price + Math.floor(seat.patience / 10) + Math.min(3, state.streak);
      state.served++;
      this.hand = "";
      this.seats[index] = { eating: 4 };
    } else {
      seat.patience = Math.max(1, seat.patience - 10);
      state.streak = 0;
    }
  }

  step() {
    const n = ++state.steps;

    // 1. Pans
    for (const pan of this.pans) if (pan) pan.time++;

    // 2. Board
    if (this.board !== null && this.board < 5 && !this.hand) this.board++;

    // 3. Plates
    for (const plate of this.plates) if (plate.missing > 0) plate.missing--;

    // 4. Belt
    if (n % 2 === 0) {
      this.belt.pop();
      this.belt.unshift(BELT_LIST[this.beltNext]);
      this.beltNext = (this.beltNext + 1) % BELT_LIST.length;
    }

    // 5. Seats
    const smoke = this.pans.some((pan) => pan && this.foodIn(pan) === "x");
    for (let i = 0; i < 3; i++) {
      const seat = this.seats[i];
      if (seat?.eating) {
        seat.eating--;
        if (seat.eating === 0) this.seats[i] = null;
      } else if (seat) {
        seat.patience -= smoke ? 2 : 1;
        if (seat.patience <= 0) this.leaveAngry(i);
      }
    }

    // 6. New customers
    if (CUSTOMERS.has(n)) this.queue.push(CUSTOMERS.get(n));

    // 7. Sitting down
    for (let i = 0; i < 3; i++) {
      if (!this.seats[i] && this.queue.length > 0) {
        const dish = this.queue.shift();
        this.seats[i] = { dish, patience: DISHES[dish].patience };
      }
    }

    // 8. End
    if (state.lost >= 3) state.over = true;
    else if (n >= LAST_CUSTOMER && this.queue.length === 0 && this.seats.every((s) => !s)) state.won = true;
  }

  leaveAngry(i) {
    this.seats[i] = null;
    state.lost++;
    state.streak = 0;
    for (const other of this.seats) if (other?.dish) other.patience = Math.max(1, other.patience - 5);
  }

  publish() {
    state.hand = this.hand;
    state.belt = this.belt.join("");
    state.board = this.board === null ? "" : this.board === 5 ? "T" : "t," + this.board;
    state.pans = this.pans.map((pan) => {
      if (!pan) return "";
      const food = this.foodIn(pan);
      return food === "x" ? "x" : food + "," + pan.time;
    });
    state.plates = this.plates.map((p) => (p.missing > 0 ? "-," + p.missing : p.parts));
    state.seats = this.seats.map((s) => (!s ? "" : s.eating ? "eats," + s.eating : s.dish + "," + s.patience));
    state.queue = this.queue.join(" ");
    for (const { place, box, text } of this.views) {
      const { color, label = "" } = this.look(place);
      box.setFillStyle(color);
      text.setText(label);
    }
    this.topText.setText(`POINTS ${state.points}   LOST ${state.lost}`);
  }

  // The colour and the text of a place
  look({ type, index }) {
    switch (type) {
      case "belt": return { color: COLORS[this.belt[index]] ?? EMPTY };
      case "hand": return { color: !this.hand ? EMPTY : COLORS[this.hand] ?? COLORS.dish };
      case "board": return { color: this.board === null ? EMPTY : this.board === 5 ? COLORS.T : COLORS.t };
      case "pan": {
        const pan = this.pans[index];
        if (!pan) return { color: EMPTY };
        const food = this.foodIn(pan);
        return { color: food === "x" ? COLORS.x : food === pan.kind ? COLORS.m : COLORS.M };
      }
      case "plate": {
        const plate = this.plates[index];
        return plate.missing > 0 ? { color: 0x7b2d26 } : { color: 0x6c757d, label: plate.parts };
      }
      case "seat": {
        const seat = this.seats[index];
        if (!seat) return { color: EMPTY };
        return seat.eating ? { color: 0x2a9d8f } : { color: 0x7209b7, label: `${seat.dish}\n${seat.patience}` };
      }
      default: return { color: 0x495057, label: "BIN" };
    }
  }

  update() {
    const aPressed = this.keys.a.isDown && !this.aWasDown;
    this.aWasDown = this.keys.a.isDown;
    if (state.over || state.won) {
      if (aPressed) this.newGame();
    } else if (++this.ticks % 12 === 0) {
      this.step();
    }
    this.publish();
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
