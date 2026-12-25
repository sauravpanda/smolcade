# Smolcade experiments

What we tested, how, and how sure we can be.
Measured on 24 December 2026 on one Apple M1 Max running macOS 27.0.1.

| Question | Answer | Evidence |
|---|---|---|
| Does the same game always replay the same way? | Yes, on this Mac | 0 of 900 reruns differed |
| Is it fast enough for agents to test with? | Yes | About 400,000 ticks per second, 6,700 times real time |
| Did the random spin fix endless rallies? | Yes | Stuck games fell from 98.3% to 0% |
| Do error messages help fix typos? | Mostly | All 1,000 typos caught; 75.6% got the right suggestion |
| Does the browser build match the native version? | Yes, after fixing the maths | Pong: 0 of 200 differed. All-maths script: 100 of 100 differed before the fix, 0 of 100 after |
| Do games that create and remove objects stay repeatable? | Yes | Native against browser: 0 of 200 games differed |
| Do agents do better with Smolcade than Phaser? | **No sign of it so far** | Three pilots, no full run: equal success, 30% more tokens with Smolcade |

Rerun experiments 1 to 4 in about a minute:

    cargo build --release && python3 experiments/run.py

Raw numbers are in [experiments/results.json](experiments/results.json).

## How to read the numbers

**95% range** means: given how much we sampled, the true value is probably in
this range. A narrow range means a more certain answer. Zero failures never
proves zero risk, so those results get a range too.

**Control** means a comparison that should come out differently. It shows the
test is able to notice a problem.

## 1. Does the same game always replay the same way?

**Why it matters.** An agent can only trust a test that gives the same answer
every time.

**What we did.** Made 100 Pong games, each with its own random seed and button
presses. Ran each one 10 times, in a new process each time, for 5,000 ticks
(83 seconds of play). Compared the complete final reports.

**Result.** 0 of 900 reruns differed from the first run of the same game.

**Control.** All 100 games gave different results from each other, so the
comparison does notice differences.

**Limits.** One computer, one game. It says nothing yet about other systems or
browsers.

## 2. How fast is it?

**What we did.** Timed 200,000 ticks (55 minutes of play) 40 times, one run at
a time, including start-up.

| | Ticks per second |
|---|---|
| Average | 402,056 |
| 95% range for the average | 394,779 to 409,333 |
| Slowest run | 327,468 |
| Fastest run | 427,382 |

**In plain words.** An hour of Pong takes about half a second to simulate.

**Limits.** Pong is tiny and nothing is drawn. Bigger games will be slower.

## 3. Did the random spin fix endless rallies?

**Why it matters.** A dead-centre hit could start a rally that never ended. The
fix adds a little random spin to every bounce.

**What we did.** Played the same 300 seeds with the spin and with it removed.
Each game ran 10 minutes with nobody touching the controls. We called a game
"stuck" if nobody scored in the last 5 minutes.

| | Without spin | With spin |
|---|---|---|
| Stuck games | 295 of 300 (98.3%) | 0 of 300 (0%) |
| 95% range | 96.2% to 99.3% | 0% to 1.3% |
| Typical points scored | 15 | 182 |
| Fewest points in any game | 0 | 150 |

**In plain words.** The two ranges are nowhere near each other, so this is not
luck. The spin is what stops the rallies.

**Limits.** We recreated the old version by deleting the spin from today's
code. The original version was never saved. The player never moved, so this
does not cover every way of playing.

## 4. Do error messages help fix typos?

**Why it matters.** Good errors let an agent fix a mistake in one step.

**What we did.** Made 1,000 random one-slip typos in real names (a letter
swapped, dropped, added or changed), 250 for each kind of name. Checked what
the error said.

| The error... | Result | 95% range |
|---|---|---|
| caught the mistake | 100% | 99.6% to 100% |
| gave the right line | 100% | 99.6% to 100% |
| listed the right name among the valid ones | 100% | 99.6% to 100% |
| suggested exactly the right name | 75.6% | 72.8% to 78.2% |
| suggested a **wrong** name | 13.9% | 11.9% to 16.2% |

The other 10.5% got the list of names but no suggestion. Length matters most:

| Real name | Right suggestion | 95% range |
|---|---|---|
| 4 letters or more, like `player` | 86.1% | 83.4% to 88.5% |
| Under 4 letters, like `vx` | 51.8% | 46.2% to 57.3% |

**In plain words.** For short names the guess is close to a coin flip. Typing
`v` for `vx` suggests `h`. Some of these cannot be guessed by anyone.

**Worth trying.** Give no guess when several names are equally close, since the
valid names are listed anyway. That should cut the wrong suggestions.

**Limits.** These typos are random. Mistakes made by real models will be
different, and may be easier or harder.

## 5. Is there a risk to browser and native matching?

**Why it matters.** Milestone 2 needs identical results in both.

**What we did.** Lua's `^` (power) operator uses the maths library of whatever
system it runs on. The engine's other maths, such as `math.sin`, uses one
library everywhere. We compared the two on 198,801 powers.

**Result.** 19,138 (9.6%) differed, for example in the 16th decimal place:

    0.37 ^ 0.4 = 0.6718629455476418   (macOS)
    0.37 ^ 0.4 = 0.6718629455476419   (shared library)

**In plain words.** Differences this small can grow over thousands of ticks and
make two versions of a game disagree. Pong does not use `^`, but other games
will. **This is now fixed.** Experiment 7 shows the effect.

**Limits.** This shows two libraries disagree. It is not a browser test. The
inputs were an even grid, not a random sample, so there is no 95% range. This
was a one-off check and is not part of `run.py`.

## 6. Does the browser build match the native version?

**Why it matters.** Agents test natively, but people will play in a browser.
Both must behave the same.

**What we did.** Played 200 Pong games of 5,000 ticks in both versions, each
with its own seed and button presses. Compared the final state of each pair.

**Result.** 0 of 200 games differed. From 200 games, the true rate for games
like these is probably below 1.9% (95% range: 0% to 1.9%).

**Control.** All 200 games gave different results from each other.

**In a real browser.** The 200 games ran in Node, which shares its engine with
Chrome. We also ran 300 ticks in a Chromium browser page. Its fingerprint of
the final state, `2614c44aa4bc754f`, was identical to the native one.

**Limits.** Only Pong, which never uses `^`; see experiment 7. Real Safari,
Firefox and phones are untested. A script that recurses without end also gives
a different error in the browser, so games near the memory limit could differ.

Rerun it with `node experiments/browser.mjs`. The file lists the build steps.

## 7. Did fixing the maths make the versions match?

**Why it matters.** Pong hides this problem because it uses so little maths.

**What we did.** Wrote a script that does nothing but powers, logarithms and
number formatting, and feeds each result into the next tick. One different
digit anywhere changes the ending. Ran 100 seeds for 1,000 ticks in both
versions, before and after the fix.

| | Games that differed | 95% range |
|---|---|---|
| Before the fix | 100 of 100 | 96.3% to 100% |
| After the fix | 0 of 100 | 0% to 3.7% |

**In plain words.** A game with heavy maths would have played differently in
the browser every time. Now it does not.

**Also checked.** Fixed expected results made on macOS are now part of the
engine's tests. They were also run on Linux in Docker and matched there.

**Limits.** The script is built to be a worst case, so 100% is not how often
real games would have been affected.

Rerun it with `node experiments/browser.mjs`.

## 8. Benchmark pilot: are the games the right difficulty?

**Why it matters.** If a model succeeds every time with both engines, the
benchmark cannot show which one is better.

**What we did.** Claude Haiku 5.5 built 10 small games once with each engine, 20
attempts in all. Hidden checks played each game. It ran on a Claude plan.

| | Smolcade | Phaser |
|---|---|---|
| Correct games, as first scored | 9 of 10 | 9 of 10 |
| Correct games, after fixing two checks | 10 of 10 | 10 of 10 |
| Tokens per attempt | 39,000 | 56,000 |

**The two failures were our mistake.** Both were in Breakout, one per engine. The
checks wanted things the description never said. The fix applies to both engines.

**In plain words.** The games are too easy. This was a trial of the benchmark, not
a result: it does **not** show that the engines are equal, or that Smolcade needs
fewer tokens. With one run per game, luck alone could explain the token gap.

**Next.** Harder games: see experiment 9.

## 9. Second pilot: harder games

**What we did.** Wrote 14 harder games, such as Reversi and Minesweeper. Haiku 5.5
built each one 3 times with each engine, 84 attempts in all.

| | Smolcade | Phaser |
|---|---|---|
| Correct games | 7 of 42 | 11 of 42 |
| Cut off by our reply limit | 32 of 42 | 28 of 42 |
| Correct, of the attempts that were not cut off | 7 of 10 | 11 of 14 |

**What went wrong.** We allowed 16,000 tokens for one reply, including the model's
thinking. In 60 of 84 attempts the model used that up in its very first reply,
before it had finished a game.

**In plain words.** We mostly measured our own limit. Phaser is ahead here, but
the gap (10 points, 95% range: 8 behind to 27 ahead) could easily be luck.

**A fairness problem we found.** After this pilot, checks were added for buttons
held down while a game ends. They failed 3 Phaser games and no Smolcade games,
and the descriptions only hinted at the rule. The next pilot states it plainly.

**Next.** A higher limit for both engines: see experiment 10.

## 10. Third pilot: the same games with a higher limit

**What we did.** Ran the 14 games of experiment 9 again, 84 attempts, with up to
64,000 tokens per reply. The rule for going on was fixed before the run.

| | Smolcade | Phaser |
|---|---|---|
| Correct games | 40 of 42 | 39 of 42 |
| Tokens per attempt | 156,000 | 120,000 |
| Replies per attempt | 5.0 | 3.8 |

**Success: no difference seen.** The gap is 2 points (95% range: 10 behind to
15 ahead). One check wrongly failed 3 Phaser games and was corrected; before that,
Phaser had 36.

**Tokens: Smolcade used 30% more** (95% range over games like these: 3% to 62% more).
Our target was half as many.

**Where the extra tokens come from.** We read the saved conversations:

- **More replies.** Every reply reads the whole conversation again, about 25,700 tokens
  with either engine. So the 1.2 extra replies explain most of the gap.
- **Extra reading.** In 18 of 42 attempts the agent looked up the Smolcade documents. No
  Phaser agent did.
- **Long object lists.** `game.json` listed 51 objects on average, and 89% were numbered
  copies such as `cell1`, `cell2`. Minesweeper needed about 128. Smolcade cannot create
  objects during play yet, so agents must write them all out.

This explains what happened, but it does not prove that fixing it closes the gap.

**In plain words.** A small model makes games like these about equally well with both
engines, and Smolcade costs more. 94% success is too high for a useful full run, so the
rule says stop. These games also leave out things Smolcade cannot do yet.

**Next.** Improve the engine where the tokens went, then measure again.

## 11. Creating and removing objects

**Why it matters.** In the third pilot, agents wrote out 51 objects per game by hand.
A script can now create them in a loop. An order that depends on memory addresses would
make games unrepeatable, so everything goes by name: updates, drawing, loops and reports.

**Is it repeatable?** We compared the native and the browser version again:

| Game | Games that differed | 95% range |
|---|---|---|
| `games/lawn`: 128 created objects, removed and added by the player | 0 of 100 | 0% to 3.7% |
| `experiments/objects`: about 2,000 objects created and removed in 60 ticks, up to the limit of 1,000 at once | 0 of 100 | 0% to 3.7% |
| Pong and the maths script, as in experiments 6 and 7 | 0 of 300 | 0% to 1.3% |

**Control.** Every seed of a game gave a different result, so the comparison does notice differences.

**Do old games still work?** We ran 88 games written before this change, 86 of them by
agents in the pilots or as benchmark solutions, with the old and the new engine. All full reports
and all test results were the same.

**Speed.** We counted processor time, because the Mac was busy, and let the engines take turns:

| Game | Before, ticks per second | After |
|---|---|---|
| Pong | 380,800 (95% range: 376,700 to 384,900) | 373,600 (369,700 to 377,600) |
| 128 cells from `game.json`, all recoloured every tick | 9,800 (9,600 to 10,000) | 13,600 (13,300 to 13,800) |
| The same cells made by `create` | not possible | 13,300 (13,000 to 13,600) |
| 10 objects created and removed per tick, about 430 alive | not possible | 3,000 (2,900 to 3,000) |
| 1,000 objects, all moved every tick | not possible | 1,000 (990 to 1,060) |

**In plain words.** Pong is 2% slower and games with many objects are 38% faster. Even
the slowest case runs 17 times faster than real time.

**Where did the extra replies go?** We read the third pilot's 84 conversations again and
changed what would matter for any game:

| What we saw | What changed |
|---|---|
| Attempts that opened the Pong example took 6.7 replies, the others 3.8. The guide told them to look at it | The guide is now one complete game and says that it is the whole manual. A test runs that game |
| After a failed test, 19 of 21 changed files were the agent's own `tests.lua`. The only message was often `assertion failed!` | A failed test shows its line, the tick and the `state` |
| Several of those tests pressed a button twice without letting go | The guide says so, with an example |
| 39 of 42 ran `sim --ascii` to see the screen, usually in a reply of its own | `check` draws the screen, with its text |
| `sim` listed hidden objects one by one, and speeds of zero | Reports for the pilot's games are 39% shorter: 2,043 characters instead of 3,368 |

**Limits.** No model has used the new version, so we do not know yet whether agents need
fewer replies. The guide grew from 2,500 to 4,600 characters, which every reply reads
again. The attempts that opened the example may also have been slower for other reasons.

Rerun the comparison with `node experiments/browser.mjs`.

## Not proven yet

- That the browser version matches in real Safari, Firefox or on phones.
- That results match on Windows, or on GitHub's own Linux machines.
- That agents do better with Smolcade, in success or in tokens. The pilots point the
  other way on tokens. The [benchmark](benchmark/README.md) has not had a full run.
