// What was pressed in a game, tick by tick, and how to pack that into a short text for a link.
// The engine is deterministic, so this and the seed are the whole game. Works in a browser and
// in Node.
//
// A link comes from a stranger. `unpack` only ever makes numbers, and checks each of them.

// Half an hour. A longer game cannot be sent.
export const MOST_TICKS = 30 * 60 * 60;
// Also for a game that comes as a file.
export const MOST_CHARACTERS = 200_000;
const MOST_TURNS = 50;
const MOST_POSITION = 4095;
const FORMAT = 1;
const NONE = -1; // instead of a position, while nobody points

// `reason` is "broken" or "version".
export class LinkError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}
const broken = () => new LinkError("broken");

// Neighbouring ticks with the same input are one run: [buttons, x, y, ticks].
export class Tape {
  runs = [];
  ticks = 0;

  add(buttons, x = NONE, y = NONE, ticks = 1) {
    const last = this.runs.at(-1);
    if (last && last[0] === buttons && last[1] === x && last[2] === y) last[3] += ticks;
    else this.runs.push([buttons, x, y, ticks]);
    this.ticks += ticks;
  }

  // A new tape with only the first `ticks`.
  cut(ticks) {
    const tape = new Tape();
    for (const [buttons, x, y, count] of this.runs) {
      const left = Math.min(count, ticks - tape.ticks);
      if (left <= 0) break;
      tape.add(buttons, x, y, left);
    }
    return tape;
  }

  // Returns a function that gives the run of each next tick, beginning after `ticks`.
  from(ticks) {
    let [run, left] = [0, ticks];
    while (run < this.runs.length && left >= this.runs[run][3]) left -= this.runs[run++][3];
    return () => {
      const now = this.runs[run];
      if (now && ++left >= now[3]) [run, left] = [run + 1, 0];
      return now;
    };
  }
}

// What the player does, a little calmer: a hand trembles, and every pixel of that would cost room
// in the link. The game gets exactly what is recorded. A pointer that is down moves at most every
// second tick, and only by 2 pixels or more. Going down, letting go and the buttons are never late.
export class Hand {
  at = null;
  late = false;

  next({ buttons, pointer }) {
    const now = pointer && pointer.map(Math.round);
    if (!now || !this.at) this.at = now;
    else if (this.late && Math.max(Math.abs(now[0] - this.at[0]), Math.abs(now[1] - this.at[1])) >= 2) this.at = now;
    this.late = !this.late;
    return [buttons, ...(this.at ?? [NONE, NONE])];
  }
}

// Two mixed 32-bit numbers. Finds accidents, not forgeries: anyone can make a link anyway.
function mix(bytes, state = [0x9e3779b9, 0x85ebca6b]) {
  let [a, b] = state;
  for (const byte of bytes) {
    a = Math.imul(a ^ byte, 0x01000193);
    b = Math.imul(b ^ byte, 0x5bd1e995);
    b ^= b >>> 15;
  }
  a = Math.imul(a ^ (a >>> 16) ^ b, 0x85ebca6b);
  b = Math.imul(b ^ (b >>> 13) ^ a, 0xc2b2ae35);
  return [(a ^ (a >>> 13)) >>> 0, (b ^ (b >>> 16)) >>> 0];
}

const hex = (number, digits = 8) => number.toString(16).padStart(digits, "0");

// 12 hex digits that change with the engine and with everything that matters in the game's
// files. The names of its pictures do not: the website packs them into other files.
export function versionOf(wasm, sources) {
  const encoder = new TextEncoder();
  let state = mix(new Uint8Array(wasm));
  for (const name of [...sources.keys()].sort()) {
    let text = sources.get(name);
    if (name === "game.json") text = JSON.stringify(JSON.parse(text), (key, value) => (key === "image" ? undefined : value));
    state = mix(encoder.encode(`${name}\0${text}\0`), state);
  }
  return hex(state[0]) + hex(state[1]).slice(0, 4);
}

// ---- Numbers to bits: an adaptive binary range coder, like the one in LZMA. It guesses each
// bit from those before it in the same place, and a good guess costs far less than one bit.

const TOP = 2 ** 24;
const ONE = 65536;

// How likely a 0 is, for each place that a bit can stand in.
class Guesses {
  chances = new Map();
  // Returns the part of `range` that means 0.
  split(place, range) {
    this.guess = this.chances.get(place);
    if (!this.guess) this.chances.set(place, (this.guess = { zero: ONE / 2, seen: 0 }));
    return (range >>> 16) * this.guess.zero;
  }
  learn(bit) {
    const { guess } = this;
    guess.zero += Math.trunc(((bit ? 0 : ONE) - guess.zero) / (guess.seen + 1.6));
    guess.zero = Math.max(64, Math.min(ONE - 64, guess.zero));
    if (guess.seen < 24) guess.seen++;
  }
}

class Encoder {
  bytes = [];
  guesses = new Guesses();
  low = 0;
  range = 0xffffffff;
  held = null; // the last byte, as long as a carry can still change it
  full = 0; // bytes of 255 after it

  shift() {
    if (this.low < 0xff000000 || this.low >= 2 ** 32) {
      const carry = this.low >= 2 ** 32 ? 1 : 0;
      if (this.held !== null) this.bytes.push((this.held + carry) & 255);
      for (; this.full > 0; this.full--) this.bytes.push((255 + carry) & 255);
      this.held = Math.floor(this.low / TOP) & 255;
    } else this.full++;
    this.low = (this.low % TOP) * 256;
  }
  check() {}
  bit(place, bit) {
    const zero = this.guesses.split(place, this.range);
    if (bit) {
      this.low += zero;
      this.range -= zero;
    } else this.range = zero;
    this.guesses.learn(bit);
    while (this.range < TOP) {
      this.range = (this.range * 256) >>> 0;
      this.shift();
    }
    return bit;
  }
  end() {
    for (let i = 0; i < 5; i++) this.shift();
    // The decoder reads zeros after the end.
    while (this.bytes.at(-1) === 0) this.bytes.pop();
    return this.bytes;
  }
}

class Decoder {
  guesses = new Guesses();
  at = 0;
  code = 0;
  range = 0xffffffff;

  constructor(bytes) {
    this.bytes = bytes;
    for (let i = 0; i < 4; i++) this.next();
  }
  next() {
    // The encoder leaves out at most a few zeros. More are not from it.
    if (this.at > this.bytes.length + 8) throw broken();
    this.code = this.code * 256 + (this.bytes[this.at++] ?? 0);
  }
  check(ok) {
    if (!ok) throw broken();
  }
  bit(place) {
    const zero = this.guesses.split(place, this.range);
    const bit = this.code >= zero ? 1 : 0;
    if (bit) {
      this.code -= zero;
      this.range -= zero;
    } else this.range = zero;
    this.guesses.learn(bit);
    while (this.range < TOP) {
      this.range = (this.range * 256) >>> 0;
      this.next();
    }
    return bit;
  }
}

// What follows works both ways. With an encoder it writes the value it is given, with a
// decoder it ignores that and returns the one it reads. Only a decoder minds what it gets.

// A whole number from 0: first how many bits it has, then the bits.
function number(coder, place, value) {
  let size = 0;
  const bits = value === undefined ? 0 : 31 - Math.clz32(value + 1);
  while (coder.bit(`${place}#${size}`, size < bits ? 1 : 0)) coder.check(++size <= 20);
  let result = 1;
  for (let i = size - 1; i >= 0; i--) {
    result = result * 2 + coder.bit(`${place}${size},${i}`, value === undefined ? 0 : ((value + 1) >> i) & 1);
  }
  return result - 1;
}

// Below zero too.
function signed(coder, place, value) {
  if (!coder.bit(`${place}?`, value ? 1 : 0)) return 0;
  const below = coder.bit(`${place}-`, value < 0 ? 1 : 0);
  const size = number(coder, place, value === undefined ? undefined : Math.abs(value) - 1) + 1;
  return below ? -size : size;
}

const speed = (distance) => Math.min(4, 32 - Math.clz32(Math.abs(distance)));

function codeRuns(coder, ticks, runs) {
  const result = [];
  let [buttons, x, y] = [0, NONE, NONE];
  let [lastX, lastY, moveX, moveY] = [0, 0, 0, 0];
  let kind = "s"; // what changed at the last run
  for (let done = 0; done < ticks; ) {
    const next = runs?.[result.length];
    // The first run can be the same as nothing held.
    const pressed = coder.bit(`b${kind}`, next && next[0] !== buttons ? 1 : 0);
    if (pressed) {
      const change = next && next[0] ^ buttons;
      let tree = 1;
      for (let i = 5; i >= 0; i--) tree = tree * 2 + coder.bit(`c${tree}`, (change >> i) & 1);
      buttons ^= tree - 64;
    }
    const touched = coder.bit(`p${kind}${pressed}`, next && (next[1] !== x || next[2] !== y) ? 1 : 0);
    if (touched && x !== NONE && coder.bit("up", next && next[1] === NONE ? 1 : 0)) {
      [x, y, moveX, moveY] = [NONE, NONE, 0, 0];
    } else if (touched) {
      const way = x === NONE ? ["dx", "dy"] : [`x${speed(moveX)}${Math.sign(moveX)}`, `y${speed(moveY)}${Math.sign(moveY)}`];
      const down = x === NONE;
      moveX = signed(coder, way[0], next && next[1] - lastX);
      moveY = signed(coder, way[1], next && next[2] - lastY);
      [x, y] = [lastX + moveX, lastY + moveY];
      coder.check(x >= 0 && y >= 0 && x <= MOST_POSITION && y <= MOST_POSITION);
      [lastX, lastY] = [x, y];
      if (down) moveX = moveY = 0;
    }
    coder.check(pressed || touched || result.length === 0);
    kind = touched ? (x === NONE ? "u" : "m") : "k";
    const count = number(coder, `n${kind}`, next && next[3] - 1) + 1;
    done += count;
    coder.check(done <= ticks);
    result.push([buttons, x, y, count]);
  }
  return result;
}

// `from` is where the game that is shown begins, and `turns` are the ticks at which somebody
// else took over.
function codeBody(coder, { ticks, from, turns, runs } = {}) {
  const length = number(coder, "ticks", ticks);
  coder.check(length <= MOST_TICKS);
  const start = number(coder, "from", from);
  const count = number(coder, "turns", turns?.length);
  coder.check(start <= length && count <= MOST_TURNS);
  const taken = [];
  let last = start;
  for (let i = 0; i < count; i++) {
    last += number(coder, "turn", turns && turns[i] - last);
    coder.check(last <= length);
    taken.push(last);
  }
  return { ticks: length, from: start, turns: taken, runs: codeRuns(coder, length, runs) };
}

// ---- Bytes to letters and digits only, because some apps end a link at other signs or read
// them as bold and italic. 32 bytes make 43 characters, as many as in base64.

const SIGNS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const BLOCK = 32;
const charactersFor = (bytes) => Math.ceil((bytes * 8) / Math.log2(62));
const FULL = charactersFor(BLOCK);

function toText(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += BLOCK) {
    const block = bytes.slice(i, i + BLOCK);
    let value = block.reduce((sum, byte) => sum * 256n + BigInt(byte), 0n);
    let part = "";
    for (let n = charactersFor(block.length); n > 0; n--) {
      part = SIGNS[Number(value % 62n)] + part;
      value /= 62n;
    }
    text += part;
  }
  return text;
}

function toBytes(text) {
  const bytes = [];
  for (let i = 0; i < text.length; i += FULL) {
    const part = text.slice(i, i + FULL);
    const size = Math.floor((part.length * Math.log2(62)) / 8);
    if (charactersFor(size) !== part.length) throw broken();
    let value = 0n;
    for (const sign of part) {
      const digit = SIGNS.indexOf(sign);
      if (digit < 0) throw broken();
      value = value * 62n + BigInt(digit);
    }
    const block = [];
    for (let n = 0; n < size; n++) {
      block.unshift(Number(value & 255n));
      value >>= 8n;
    }
    if (value !== 0n) throw broken();
    bytes.push(...block);
  }
  return bytes;
}

// ---- The whole text: format, version, seed, final hash, check, and then the packed ticks.

const HEAD = 1 + 6 + 4 + 8;
const CHECK = 4;
const fromHex = (text) => text.match(/../g).map((pair) => parseInt(pair, 16));
const toHex = (bytes) => bytes.map((byte) => hex(byte, 2)).join("");
const checkOf = (head, body) => fromHex(hex(mix([...head, ...body])[0]));

export function pack({ version, seed, hash, tape, from = 0, turns = [] }) {
  const coder = new Encoder();
  codeBody(coder, { ticks: tape.ticks, from, turns, runs: tape.runs });
  return sign({ version, seed, hash, body: coder.end() });
}

// The head and the check around packed ticks. Exported for the tests, which put noise in it.
export function sign({ version, seed, hash, body }) {
  const head = [FORMAT, ...fromHex(version), ...fromHex(hex(seed)), ...fromHex(hash)];
  return toText([...head, ...checkOf(head, body), ...body]);
}

// The reverse, or a LinkError. `size` is that of the game's screen: nobody can point outside it.
export function unpack(text, version, [wide, high] = [MOST_POSITION, MOST_POSITION]) {
  if (typeof text !== "string" || text.length > MOST_CHARACTERS) throw broken();
  const bytes = toBytes(text);
  if (bytes.length < HEAD + CHECK) throw broken();
  const head = bytes.slice(0, HEAD);
  const check = bytes.slice(HEAD, HEAD + CHECK);
  const body = bytes.slice(HEAD + CHECK);
  if (checkOf(head, body).some((byte, i) => byte !== check[i])) throw broken();
  if (head[0] !== FORMAT || toHex(head.slice(1, 7)) !== version) throw new LinkError("version");
  const { ticks, from, turns, runs } = codeBody(new Decoder(body));
  if (ticks === 0 || runs.some(([, x, y]) => x > wide || y > high)) throw broken();
  const tape = new Tape();
  for (const run of runs) tape.add(...run);
  return { seed: parseInt(toHex(head.slice(7, 11)), 16), hash: toHex(head.slice(11)), tape, from, turns };
}
