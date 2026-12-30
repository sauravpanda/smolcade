# Smolcade plan

Smolcade is a 2D game engine for AI agents: write a game, run it, read what
happened and fix it, all as text. This file tracks what is next and why.

## Rules that shape every change

- Game authors see three small files and never touch Rust.
- The same inputs give the same result, on every platform.
- `GAMES.md` stays small enough for a cheap model to read in full.
- `smolcade-core` has no file system, clock or OS access. The CLI and the
  browser player are thin shells around it.

## 0. Ownership

- [x] Engine in the main checkout, with licences and package metadata
- [x] `cargo publish --workspace --dry-run` passes
- [x] Engine merged to `main` on GitHub
- [ ] CI running: blocked by GitHub billing, so checks run locally for now
- [x] `smolcade` and `smolcade-core` 0.0.1 published to crates.io
- [ ] `smolcade` claimed on npm, when the browser package exists

Publishing makes the source public for good, even while the GitHub repository
is private. crates.io forbids crates that only reserve a name, so publish the
working engine, not an empty placeholder.

## 1. Native engine and Pong: done

## 2. Pong in the browser: next

Steps 1 and 2 decide whether the approach works.

1. **Build the core for `wasm32-unknown-unknown`: done.** 200 Pong games match
   native exactly. The file is 205 KB compressed.
2. **Close the known determinism gap: done.** Powers, number text and table
   layout no longer depend on the platform.
3. **Prove web and native match: done locally.** Still to do: build the browser
   version and run the comparison in CI, once CI runs.
4. **Draw and play: done.** Keyboard, mouse and touch work at a fixed 60 ticks per
   second. Still to do: try real phones, Safari and Firefox.
5. **Close the tooling gap: done.** `sim --input` and `step` accept touches, such as
   `@160,90`, so agents can test touch controls.

Done when Pong plays on a phone and every recorded hash matches.

## 3. Benchmark against Phaser: no advantage shown, full run to be decided

The method, limits and cost are in [benchmark/README.md](benchmark/README.md).
It runs on a Claude plan, without the API. The first pilot's games were too easy.
The second pilot's were harder, but most attempts hit our limit on the length of one
reply. With a higher limit, the third pilot succeeded 94% of the time with both engines
together, and Smolcade used 30% more tokens. By the rule fixed beforehand there is no
full run with these games.

**Measured again with 14 new, longer games.** In this pilot 69% of the attempts succeeded with
both engines together, so the rules allow a full run with all 14. Smolcade succeeded about as
often as Phaser (28 against 30 of 42) and used 20% more tokens. One game, `runner`, had an
unclear sentence. It was corrected, and 6 of 6 new attempts passed. Another, `cavern`, always hits the
limit for one reply and stays as it is. Details: experiments 10 and 15 in [EXPERIMENTS.md](EXPERIMENTS.md).

**Next: decide about the full run.** With 20 runs per game and engine it could use up to about 47% of a plan's weekly
limit, with 40 runs 93%. It would measure the engine from before sprites and the camera.

How the benchmark works:

- 10 to 14 games, each built by the same small model with each engine.
- Same prompts, token limit and number of attempts. Several runs per game.
- Pass or fail comes from checks written before any run, not from the agent's
  own tests.
- Measure success rate, tokens used and number of fixes.
- Choose games that need only what Smolcade has at that point, and say so in
  the results. Otherwise missing features decide the outcome.

What counts as success, fixed before running it: at least 20
percentage points higher success rate, or equal success with half the tokens.
"Equal" means the 95% range rules out Smolcade being 10 or more points worse.
If neither holds, change the design before adding features.

## 4. Platformer and top-down shooter: done

- Done: create and remove objects during play, in an order that stays repeatable.
- Done: a platformer and a shooter, in `games/`. They showed a need for one function,
  `move`, which stops at walls.
- Sprites and sound: neither game needs them to work, so they wait. Sprites would help
  most in the shooter, where you cannot see which way the player aims.

## 5. Smolony, a real-time strategy game: new look and all five deeper steps done

`games/smolony` is a random map against one computer opponent, played by touch or mouse.
The first version needed no change of the engine. It showed these gaps, worst first:

1. Done: a game can have several files. Smolony hit the limit of 200 local names in one,
   and now has twelve.
2. Done: `sim --player` lets a script play. Balance is measured with it.
3. **Text is above every rectangle,** so no panel can cover the map.
4. **No pathfinding, and nothing keeps units apart.** This took about 250 lines of Lua and
   hid the worst bug.
5. Done: pictures. People, buildings and land are drawn from our own 3D models.
6. The browser always starts with seed 1.
7. No hover or right-click.
8. The tools do not show time or work per tick.
9. A failed test shows only the first 1,000 characters of `state`.
10. No sound.
11. Done: a camera. The map is now 1200 by 1000, about six screens when zoomed out, with a small map in a corner.

For the new look the engine learned to use several image files, to give pictures a team's
color, and to keep thousands of still pictures that are not entities.

The deeper rules come in five steps:

1. Done: Township, two charters, farms, cover, giving up.
2. Done: a foundry, rangers and blockhouses, repairs, and a new ending: a siege, a last battle, and a
   limit of 20 minutes.
3. Done: Province, siege guns and three upgrades. Soldiers alone now need long for a town center.
4. Done: a river with fords, and landing places to fight over.
5. Done: three packs of shipments to choose from, and a Harbour that takes two cards of every second shipment.

Known weak spots:

- A colony that falls far behind comes back in about 6% of matches. We wanted 15%. The rule for giving up is not the reason (tested).
- The SIEGE pack is too weak: it wins 36% against the other two. We wanted 40 to 60%.
- Militia is too weak too: it beats Growers 36% of the time, with the same goal.
- The average simulated player wins 71%, a point above the limit.
- No person has played these rules in a test. A few should.

How the game was measured: [experiments/smolony](experiments/smolony/README.md).

### What the engine should learn next

Suggested order, from what Smolony showed. Not started:

1. **Let agents see and measure:** a command that saves a picture of the game, a report of a match, and the time per tick.
2. **Sound.**
3. **Building blocks:** finding ways and keeping crowds apart, buttons and panels, animation and particles.
4. **What a finished game needs:** saving, a new map each time the page loads, pause and settings.
5. **Sharing** a game as a web page in one step.

After 1 and 3, measure against Phaser again.

## 5b. Two side games: first versions done

- **Kettle Clash** (`games/arena`): bots fight, and anyone can write one. Next: a person plays whole matches, and Simmer gets
  a little stronger. Bots from strangers must be read before they run.
- **Wickwork** (`games/factory`): a small factory. Next: a person finishes it, a button for a new game, larger tiles on phones.

Both needed no change of the engine. Results: [experiments 18 and 19](EXPERIMENTS.md#18-kettle-clash-is-the-bot-arena-fair).

## 5c. Three more games, and games as links: first versions done

- **Second Helping** (`games/pudding`): next, larger shop text on an upright phone. A reload loses all progress, because the
  engine saves nothing.
- **Five More Minutes** (`games/snooze`): next, a fan that is worth its price, and a word in the menu that the second and third
  bed are harder.
- **Underknock** (`games/underknock`): next, find out from people whether the echo of a lost digger is worth it.
- **Take over from here**: Shooter and Kettle Clash can be sent as a link that others play on from. Next: try it on two real phones
  and through a chat app.

Nobody has played the new games yet. Results: [experiments 23 and 24](EXPERIMENTS.md#23-three-new-games-do-their-ideas-matter).

## 6. First public release

- Done: a demo page with all games and on-screen buttons for phones.
- Done: the website is online at https://smolcade.replit.app since 29 December 2026. Next: connect smolcade.com.
- Done: licence notices for everything in the engine. The demo is not built without them.
- Still open: a try on a real phone.
- Still open: the newest `smolcade` on crates.io.

## 7. Phone apps: the iPhone app is built, not uploaded

[apps/ios](apps/ios/README.md) has all ten games and works without internet. Its tests pass in the simulator.
Next: people play it on real iPhones, then TestFlight for friends. Kettle Clash still names keys in its help, also on a phone.
Android: later.

Out of scope for now: 3D, a visual editor and consoles.

## Open decisions

| Decision | Suggestion |
|---|---|
| Target dates | Browser build now works, so dates can be set once Pong is playable |
