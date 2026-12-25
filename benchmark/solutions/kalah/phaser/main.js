const HOUSE = 32;
const spots = []; // centres of houses 1 to 10
for (let i = 0; i < 5; i++) spots.push({ x: 80 + 40 * i, y: 130 });
for (let i = 0; i < 5; i++) spots.push({ x: 240 - 40 * i, y: 50 });
const storeSpots = [{ x: 290, y: 90 }, { x: 30, y: 90 }];
const ownerOf = house => (house < 5 ? 0 : 1); // houses and players count from 0 in here

let games = 0, before = null;

function newGame() {
  games++;
  before = null;
  Object.assign(state, {
    houses: Array(10).fill(4), stores: [0, 0],
    turn: games % 2 === 1 ? 1 : 2, extra: 0, can_undo: false, winner: 0,
  });
}

// The places that player `me` sows into from `house`, in order, for one lap.
function lap(me, house) {
  const ring = [0, 1, 2, 3, 4, "s0", 5, 6, 7, 8, 9, "s1"];
  const at = ring.indexOf(house);
  return [...ring.slice(at + 1), ...ring.slice(0, at)].filter(p => p !== "s" + (1 - me));
}

function sow(house) {
  const { turn, extra } = state, me = turn - 1;
  before = { houses: state.houses.slice(), stores: state.stores.slice(), turn, extra, winner: 0 };
  const { houses, stores } = state;
  const count = houses[house], places = lap(me, house);
  houses[house] = 0;
  let last;
  for (let n = 0; n < count; n++) {
    last = places[n % places.length];
    if (typeof last === "string") stores[me]++;
    else houses[last]++;
  }
  const again = typeof last === "string" && extra < 2;
  state.turn = again ? turn : 3 - turn;
  state.extra = again ? extra + 1 : 0;

  if (typeof last === "number" && ownerOf(last) === me && houses[last] === 1 && houses[9 - last] > 0) {
    stores[me] += 1 + houses[9 - last];
    houses[last] = houses[9 - last] = 0;
  }

  const left = [0, 1].map(p => houses.reduce((sum, n, i) => sum + (ownerOf(i) === p ? n : 0), 0));
  if (left.includes(0)) {
    houses.fill(0);
    stores[0] += left[0];
    stores[1] += left[1];
    state.winner = stores[0] > stores[1] ? 1 : stores[0] < stores[1] ? 2 : 3;
  }
  state.can_undo = true;
}

function takeBack() {
  if (!before) return;
  Object.assign(state, before, { can_undo: false });
  before = null;
}

function touchAt(x, y) {
  if (state.winner) { newGame(); return; }
  const house = spots.findIndex(s => x >= s.x - 16 && x < s.x + 16 && y >= s.y - 16 && y < s.y + 16);
  if (house >= 0 && ownerOf(house) === state.turn - 1 && state.houses[house] > 0) sow(house);
}

class Main extends Phaser.Scene {
  create() {
    this.b = this.input.keyboard.addKey("X");
    this.wasDown = false;
    const box = (s, w, h, player) => {
      this.add.rectangle(s.x, s.y, w, h, player ? 0xb04a2a : 0x2a6fb0);
      return this.add.text(s.x, s.y, "", { fontSize: "16px", color: "#ffffff" }).setOrigin(0.5);
    };
    this.houseTexts = spots.map((s, i) => box(s, HOUSE, HOUSE, ownerOf(i)));
    this.storeTexts = storeSpots.map((s, i) => box(s, 32, 100, i));
    newGame();
    this.draw();
  }
  update() {
    if (Phaser.Input.Keyboard.JustDown(this.b)) takeBack();
    const p = this.input.activePointer;
    if (p.isDown && !this.wasDown) touchAt(p.x, p.y);
    this.wasDown = p.isDown;
    this.draw();
  }
  draw() {
    this.houseTexts.forEach((t, i) => t.setText(String(state.houses[i])));
    this.storeTexts.forEach((t, i) => t.setText(String(state.stores[i])));
  }
}
new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
