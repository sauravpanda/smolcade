class Main extends Phaser.Scene {
  create() {
    this.cards = [];
    this.numbers = [];
    for (let i = 0; i < 8; i++) {
      const x = 61 + 66 * (i % 4), y = 50 + 80 * Math.floor(i / 4);
      const card = this.add.rectangle(x, y, 50, 60, 0x4361ee).setInteractive();
      card.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.touch(i));
      this.cards.push(card);
      this.numbers.push(this.add.text(x, y, "", { fontSize: "32px", color: "#101820" }).setOrigin(0.5));
    }
    this.input.on(Phaser.Input.Events.POINTER_DOWN, () => {
      if (state.won && !this.justWon) this.restart();
      this.justWon = false;
    });
    this.restart();
  }

  restart() {
    const faces = Phaser.Utils.Array.Shuffle([1, 1, 2, 2, 3, 3, 4, 4]);
    Object.assign(state, { faces, up: Array(8).fill(false), turns: 0, won: false });
    this.first = null;
    this.waiting = false;
    this.justWon = false;
  }

  touch(i) {
    if (state.won || this.waiting || state.up[i]) return;
    state.up[i] = true;
    if (this.first === null) {
      this.first = i;
      return;
    }
    const first = this.first;
    this.first = null;
    state.turns++;
    if (state.faces[i] === state.faces[first]) {
      state.won = state.up.every(Boolean);
      this.justWon = state.won; // the same touch also reaches the scene
      return;
    }
    this.waiting = true;
    this.time.delayedCall(1000, () => {
      state.up[i] = state.up[first] = false;
      this.waiting = false;
    });
  }

  update() {
    for (let i = 0; i < 8; i++) {
      this.cards[i].setFillStyle(state.up[i] ? 0xffffff : 0x4361ee);
      this.numbers[i].setText(state.up[i] ? state.faces[i] : "");
    }
  }
}

new Phaser.Game({ type: Phaser.AUTO, width: 320, height: 180, backgroundColor: "#101820", scene: Main });
