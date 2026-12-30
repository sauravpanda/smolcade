// Checks which seed a page takes from its address.
//
//     node crates/web/tests/seed.mjs
import assert from "node:assert/strict";
import { pickSeed } from "../smolcade.js";

const fixed = { "?seed=5": 5, "?game=smolony&seed=0": 0, "?seed=007": 7, "?seed=4294967295": 2 ** 32 - 1 };
for (const [search, seed] of Object.entries(fixed)) assert.equal(pickSeed(search), seed, search);

const none = [
  "", "?game=pong", "?seed", "?seed=", "?seed=-1", "?seed=1.5", "?seed=1e3", "?seed=0x10", "?seed=4294967296",
  "?seed=%205", "?seed=5%0A", "?seed=NaN", "?seed=<b>", `?seed=${"9".repeat(5000)}`,
];
const drawn = none.flatMap((search) => [pickSeed(search), pickSeed(search)]);
for (const seed of drawn) assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32);
// Two equal ones among 28 are possible, but about once in ten million runs.
assert.equal(new Set(drawn).size, drawn.length);
console.log("Seeds from addresses: fine");
