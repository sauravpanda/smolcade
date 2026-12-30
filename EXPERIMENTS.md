# Smolcade experiments

What we tested, how, and how sure we can be.
Measured from 24 December 2026 on, on one Apple M1 Max running macOS 27.0.1.

| Question | Answer | Evidence |
|---|---|---|
| Does the same game always replay the same way? | Yes, on this Mac | 0 of 900 reruns differed |
| Is it fast enough for agents to test with? | Yes | About 400,000 ticks per second, 6,700 times real time |
| Did the random spin fix endless rallies? | Yes | Stuck games fell from 98.3% to 0% |
| Do error messages help fix typos? | Mostly | All 1,000 typos caught; 75.6% got the right suggestion |
| Does the browser build match the native version? | Yes, after fixing the maths | Pong: 0 of 200 differed. All-maths script: 100 of 100 differed before the fix, 0 of 100 after |
| Is the strategy game Smolony balanced? | Mostly, for simulated players | 420 matches with today's rules. Two of three levels inside their targets, the best one a point below. One choice, Gunners, is a little too strong. Whether it is fun is not tested |
| Is the bot arena Kettle Clash fair? | Yes | 0 of 1,260 matches changed when the bots swapped sides. The best bot wins 75% |
| Can the factory game Wickwork be finished? | Yes, by simulated players | 128 of 128 games. No person has finished it yet |
| Do agents do better with Smolcade than Phaser? | **No sign of it so far** | Four pilots, no full run. In the latest, success was about equal, and Smolcade used 20% more tokens |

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

## 11. Creating objects during play

**Why it matters.** Agents listed 51 objects per game by hand. Now a short loop can
create them. But objects that come and go must not make games less repeatable.

| Check | Result |
|---|---|
| Same game natively and in the browser build | 0 of 600 games differed |
| Old games on the new engine | 88 games, all with the same results |
| Pong speed | 373,600 ticks/s, 2% slower than before |
| 128 objects, all changed every tick | 13,600 ticks/s, 38% faster than before |
| 1,000 objects, the limit, all moved every tick | 1,000 ticks/s, 17 times real time |

The first row was rerun for this page. The other rows come from the
[pull request](https://github.com/sauravpanda/smolcade/pull/19) and were not rerun.

**In plain words.** The feature works and is repeatable. Whether it saves agents
tokens is **not known yet**: no model has used it.

## 12. Real browsers

400 games per browser: 200 by keyboard, 100 by touch and 100 that are all maths. Each
end state was compared with the native engine.

| Browser | Same as native | Pong played |
|---|---|---|
| Firefox 158 | 400 of 400 | yes |
| Safari 27 on a Mac | 400 of 400 | not yet |
| Safari 18.6, iPhone 16 simulator | 400 of 400 | yes |
| Safari 27, iPhone Air simulator | 400 of 400 | yes |

`node experiments/real-browsers.mjs` repeats this. A simulator is not a real phone, so
speed on phones is still unknown.

## 13. Does the engine need to help with walls?

**What we did.** Two agents built a platformer and a shooter without any help from the
engine. Both wrote their own wall code, and it passed all their tests. Then movers walked
at random among random walls, 4,000 walks of five seconds for each row.

| Walks that ended in or behind a wall | Shooter's code | Platformer's code | New `move` |
|---|---|---|---|
| Whole numbers, separate walls | 2 | 0 | 0 |
| Whole numbers, overlapping walls | 31 | 0 | 0 |
| One decimal, separate walls | 20 | 18 | 0 |
| One decimal, overlapping walls | 50 | 22 | 0 |

**In plain words.** Wall code written by hand is wrong about 1 time in 200, which its
author does not notice. `move` was never wrong in 16,000 walks. The table comes from the
[pull request](https://github.com/sauravpanda/smolcade/pull/22). For this page we ran our
own check: 3,000 fast moves with decimals into a wall, none of which went through it.

Both games also end the same natively and in the browser build, in 100 of 100 games each.

## 14. Is a strategy game possible, and is it balanced?

**What we did.** An agent built Smolony, a real-time strategy game, without changing the
engine. Then simulated players, who only press the screen, played whole matches against
the computer opponent. The 35 maps for each player were not used for tuning: 20 were run by
the author and 15 by the reviewer.

| Player | Acts every | Won | 95% range | Matches of 10 to 15 minutes |
|---|---|---|---|---|
| Idle | never | 0 of 35 | 0% to 10% | 27 of 35 |
| Beginner | 4 s | 13 of 35 | 23% to 54% | 22 of 35 |
| Average | 1.5 s | 25 of 35 | 55% to 84% | 16 of 35 |
| Quick | 0.5 s | 32 of 35 | 78% to 97% | 15 of 35 |

**In plain words.** Better players win more, and doing nothing always loses. No match hung
or crashed. But fewer than half of the average and quick players' matches last the 10 to 15 minutes
we wanted. The others are both shorter and longer, from 6:33 to 19:38.

The quick player also builds a third barracks, so the table is not about speed alone. The
players were improved together with the rules, after the first version showed no clear
advantage for the quick one.

**Speed.** 60 units crossing the map around rocks take 0.4 ms per tick in the browser, and
1.7 ms at worst. A tick may take 16.7 ms. This was measured before the last rule changes,
which did not touch movement.

**What this cannot show:** whether the game is fun. No person has played a match yet. To repeat it:
`node experiments/smolony/matches.mjs 20 --from 301`, and `15 --from 1501`.

These are the numbers of the first version. Those of the game today are in experiment 17.

## 15. Fourth pilot: 14 new and longer games

**Why it matters.** The games of experiment 10 were too easy, and they left out things
Smolcade could not do then, such as creating objects during play.

**What we did.** Wrote 14 new games, such as a kitchen, a cave with falling boulders and a
swarm of monsters. Haiku 5.5 built each one 3 times with each engine, 84 attempts in all.
The rules were fixed before the run, and it ran only while the computer was quiet.

**Both engines together: 58 of 84 games were correct (69%, 95% range 59% to 78%).** That is
in the range we wanted, 25% to 85%, so the rules allow a full run with all 14 games.

| Average per attempt (95% range) | Smolcade | Phaser |
|---|---|---|
| Correct games | 28 of 42, 67% (52% to 79%) | 30 of 42, 71% (56% to 83%) |
| Tokens | 215,000 (189,000 to 244,000) | 179,000 (163,000 to 195,000) |
| Replies | 3.6 (3.2 to 4.0) | 2.9 (2.7 to 3.1) |

**Success: no difference seen.** Smolcade is 5 points behind (95% range: 24 behind to 15 ahead).

**Tokens: Smolcade used 20% more** (95% range: 2% to 40% more). Our target is half as many.

**Phaser's longer prompt does not explain this.** It is 4,262 tokens longer and is read again
in every reply, about 12,000 tokens per attempt. That adds to Phaser's side, so without it the gap would be
about 48,000 tokens and not 36,000. Both engines write about the same amount. Smolcade
needs more replies, and each one reads the whole conversation again.

**Why 26 attempts failed.** We read all of them, and found no wrong check.

| Cause | Attempts |
|---|---|
| Cut off at 64,000 tokens in one reply | 7: `cavern` 6 of 6, `rally` once |
| An unclear sentence of ours | 6: `runner` 6 of 6 |
| A mistake in the game | 13: Smolcade 7, Phaser 6 |

**We corrected the sentence and ran `runner` again.** All 6 new attempts were correct, 3 with each
engine. They are reported here and do not change the 58 of 84. `cavern` stays as it is: 0 of 6.

**In plain words.** The games now have the right difficulty overall, but a small model still
does about equally well with both engines, and Smolcade costs more. This is a pilot, not a
verdict.

**Limits.** One small model, and 3 attempts per game and engine. `cavern` and `runner` say
little about the engines: one always fails, the other now always works. The engine
was the version from before sprites and the camera.

**Next.** Decide about the full run. It could use half of a plan's weekly limit or more. Details are in the
[benchmark](benchmark/README.md#the-pilot-of-version-2).

## 16. Smolony on a larger map: still balanced?

**Why it matters.** The new look came with a map more than six times as large, a camera and new distances. Each of these
can break the balance.

**What we did.** A simulated player played whole matches at three levels. The rules were tuned on some seeds and
measured on others, in two rounds. The second round used seeds that nobody had looked at before.

| Player | First round | Second round | Together (95% range) | Target |
|---|---|---|---|---|
| beginner | 13 of 40 | 17 of 40 | 30 of 80, 38% (28% to 48%) | 25 to 50% |
| average | 67 of 100 | 65 of 100 | 132 of 200, 66% (59% to 72%) | 50 to 70% |
| quick | 77 of 100 | 33 of 40 | 110 of 140, 79% (71% to 85%) | 70 to 90% |

**Length:** 358 of 420 matches (85%) took 10 to 15 minutes. The target is 75%. None was a stalemate.

**Speed:** 60 frames per second at 1280 and 3840 wide on a Mac with an M1 Max. Without the graphics chip it was about 25,
in one short run at the start of a match.

**In plain words.** Better players win more often, and all three levels are inside their targets. The average player is
near the upper end, so the game may be a little easy.

**A weak spot.** Whoever falls under half the other's people is as good as beaten: 2 of 35 came back in the first round.

**What this cannot show:** whether the game is fun. No person has played a match yet, and no phone has run it. To repeat
the second round: `node experiments/smolony/matches.mjs 100 average --from 7001`, and `40 beginner` and `40 quick` from
the same seed.

## 17. Smolony with three new things to build, and a new ending

**Why it matters.** A Township can now build a foundry, which trains rangers, and blockhouses, which shoot at enemies.
Claude also played one whole match of the version before, by taps only. It lost, because its town center
fell within about a minute, almost without warning. So the rules for the end of a match changed too.

**What we did.** The rules were tuned on seeds 1 to 120. Then the author played 100 new seeds for each player, and the
reviewer 40 others. The rules were not changed after that.

| Player | Author | Reviewer | Together (95% range) | Target |
|---|---|---|---|---|
| beginner | 43 of 100 | 20 of 40 | 63 of 140, 45% (37% to 53%) | 25 to 50% |
| average | 57 of 100 | 22 of 40 | 79 of 140, 56% (48% to 64%) | 50 to 70% |
| quick | 79 of 100 | 31 of 40 | 110 of 140, 79% (71% to 85%) | 70 to 90% |

Doing nothing lost all 40 matches.

| How matches end | Author | Reviewer | Target |
|---|---|---|---|
| Took 10 to 15 minutes | 250 of 300 | 108 of 120 | 75% |
| Town centers that fell with nobody attacking | 0 of 275 | 0 of 112 | 0 |
| Shortest last attack on a town center | 20 s | 20 s | 20 s |
| Stopped at the limit of 20 minutes | 1 of 300 | 1 of 120 | under 3% |

**In plain words.** Better players still win more often, and all three levels are inside their targets. A town center now
falls only to an attack that lasts 20 seconds or more, and matches still end in time.

**Weak spots.**

- **Comebacks are rare.** Whoever fell under half the other's people won 2 of 123 times. We do not know why.
- **Militia may be too strong.** Where the player chose the charter at random and the two sides differed, Militia won 72 of
  116 (62%, 53% to 70%). The target is 40 to 60%.
- **Goods still pile up.** At 10:00 the middle player had about 550 to 1,100 unused, depending on the level.

**What this cannot show:** whether the game is fun, or whether the new ending feels fair. No person has played these
rules in a test. To repeat the reviewer's part: `node experiments/smolony/matches.mjs 40 average --from 30001`, and the same
with `beginner` and `quick`. More details: [experiments/smolony](experiments/smolony/README.md).

## 18. Kettle Clash: is the bot arena fair?

**What.** In `games/arena` two kettles fight, each driven by a short Lua script, called a bot. Anyone can add one.

**What we did.** All six bots met each other in all three arenas and from both sides. The author used seeds 101 to 118
and the reviewer seeds 70001 to 70010. Neither set was used to tune the rules.

| Bot | Author | Reviewer | Together (95% range) |
|---|---|---|---|
| Earl | 203 of 270 | 113 of 150 | 75% (71% to 79%) |
| Percolator | 190 of 270 | 102 of 150 | 70% (65% to 74%) |
| Potlid | 136 of 270 | 76 of 150 | 50% (46% to 55%) |
| Drizzle | 128 of 270 | 82 of 150 | 50% (45% to 55%) |
| Whistler | 127 of 270 | 66 of 150 | 46% (41% to 51%) |
| Simmer | 15 of 270 | 3 of 150 | 4% (3% to 7%) |

| Question | Result | Target |
|---|---|---|
| Does the starting side matter? | No: 0 of 1,260 matches changed when the bots swapped sides | 0 |
| Does one bot beat everything? | No: the best wins 75% | at most 80% |
| How many draws? | 19 of 1,260, 1.5% | under 5% |
| How long is a match? | Half take under 57 seconds, none over 90 | 60 to 90 seconds: **only partly met** |

**In plain words.** The arena is fair to both sides, and different styles can win. One of our own bots, Simmer, is
only a first opponent: it nearly always loses.

**Can an agent write a bot from the guide alone?** One did, at the first try. It won 87% of 54 matches, under slightly
older rules. That is a single try, and it also shows that bots stronger than ours are easy to find.

**What this cannot show:** whether a match is fun to watch or to play. The limits on bots stop mistakes, not bad intent:
[only run bots that you have read](experiments/arena/README.md#what-keeps-a-bot-in-its-place-and-what-does-not).

To repeat the reviewer's part: `node experiments/arena/tournament.mjs 10 --from 70001`.

## 19. Wickwork: can the factory game be finished?

**What.** In `games/factory` you dig, melt and join goods, and lay belts, until a lighthouse shines. It has nine goals.

**What we did.** A script played whole games by the same taps and drags as a person, at three speeds. A fourth player,
`messy`, first taps at random for two minutes. The author used seeds 101 to 120 and the reviewer seeds 70001 to 70012,
none of them used for tuning.

| Player | Author: finished | Reviewer: finished | Median time, author and reviewer | Longest |
|---|---|---|---|---|
| beginner | 20 of 20 | 12 of 12 | 21:24 and 21:57 | 33:18 |
| average | 20 of 20 | 12 of 12 | 15:56 and 16:06 | 16:29 |
| quick | 20 of 20 | 12 of 12 | 11:02 and 11:00 | 11:13 |
| messy | 20 of 20 | 12 of 12 | 18:28 and 18:29 | 19:02 |

Together 128 of 128 games were finished, so the true share is probably above 97%. No good was lost or doubled in any
of them.

**In plain words.** Every map we tried can be finished, and a bad start does not ruin a game.

**Weak spots.** In two games of the beginner, wrong goods jammed the last machine, and the last goal took up to 16
minutes. On an upright phone a tile is only about 26 pixels wide. A new game needs the page to be loaded again.

**What this cannot show:** whether people find it clear or fun. The script plans belts better than most people.
No person has finished the game yet.

To repeat the reviewer's part: `node experiments/factory/games.mjs 12 --from 70001`.

## 20. Smolony with a Province, siege guns and upgrades

**Why it matters.** A Township can now become a Province, which makes siege guns. There are also three upgrades. Soldiers
alone now need long to take a town center. The computer opponent uses all of it at the same prices.

**What we did.** The rules were tuned on seeds 1 to 120. Then the author played seeds 11001 to 11100 and the reviewer
seeds 82001 to 82040, with each player. The rules were not changed after that.

| Player | Author | Reviewer | Together (95% range) | Target |
|---|---|---|---|---|
| beginner | 37 of 100 | 14 of 40 | 51 of 140, 36% (29% to 45%) | 25 to 50% |
| average | 62 of 100 | 23 of 40 | 85 of 140, 61% (52% to 68%) | 50 to 70% |
| quick | 67 of 100 | 30 of 40 | 97 of 140, 69% (61% to 76%) | 70 to 90%: **a point below** |

Doing nothing lost all 40 matches.

| Question | Author | Reviewer | Together (95% range) | Target |
|---|---|---|---|---|
| Took 10 to 15 minutes | 228 of 300 | 83 of 120 | 74% (70% to 78%) | 75%: **a point below** |
| Militia beat Growers, picked at random | 42 of 82 | 11 of 30 | 47% (38% to 57%) | 40 to 60% |
| Gunners beat Harbour, picked at random | 45 of 74 | 22 of 29 | 65% (55% to 74%) | 40 to 60%: **missed** |
| Siege guns did half the damage or more | 122 of 218 | 46 of 91 | 54% (49% to 60%) | most |
| Won after falling under half the other's people | 1 of 105 | 0 of 57 | 1% (0% to 3%) | 15%, but only by step 4 |

No match took more than 20 minutes.

**Can Gunners be made weaker by changing one number?** The author tried twice, on copies of the game where one side always has
Gunners and the other Harbour. These used tuning seeds:

| Rules | Gunners won |
|---|---|
| As they are | 213 of 361, 59% |
| Smaller discount on siege guns | 223 of 363, 61% |
| Fewer points for the shipments of Harbour | 227 of 360, 63% |

Each is accurate to about 5 points, so there is no sign that either helped, and the rules stayed as they were.

**In plain words.** Siege guns matter, better players still win more often, and matches end in time. Gunners is the better of
two choices that should be equal, and whoever falls far behind still loses.

**What this cannot show:** whether the game is fun, or whether guns and walls feel fair. No person has played these rules
in a test. To repeat the reviewer's part: `node experiments/smolony/matches.mjs 40 beginner average quick --from 82001`.
More details: [experiments/smolony](experiments/smolony/README.md).

## 21. Smolony with a river and landing places

**Why it matters.** Until now the two armies could meet anywhere, and whoever fell behind had nowhere to win back ground. A river
now runs between the towns. It has two fords, and at each a landing place that gives a small income to whoever took it last.
Shipped soldiers can go ashore there. The computer opponent uses all of it at the same prices.

**What we did.** The rules were tuned on seeds 1 to 120. Then the author played seeds 12001 to 12100 and the reviewer
seeds 83001 to 83040, with each player. In the reviewer's part `beginner` won only 6 of 40, so the reviewer played 100 more
matches with it, on seeds 84001 to 84100. All of them count. The rules were not changed after that.

| Player | Author | Reviewer | Together (95% range) | Target |
|---|---|---|---|---|
| beginner | 29 of 100 | 6 of 40, then 26 of 100 | 61 of 240, 25% (20% to 31%) | 25 to 50%: **at the lower limit** |
| average | 52 of 100 | 26 of 40 | 78 of 140, 56% (47% to 64%) | 50 to 70% |
| quick | 75 of 100 | 28 of 40 | 103 of 140, 74% (66% to 80%) | 70 to 90% |

Doing nothing lost all 40 matches.

| Question | Author | Reviewer | Together (95% range) | Target |
|---|---|---|---|---|
| Took 10 to 15 minutes | 263 of 300 | 194 of 220 | 457 of 520, 88% (85% to 90%) | 75% |
| Who held more landing places won | 203 of 300 | 154 of 220 | 357 of 520, 69% (65% to 72%) | 55 to 70% |
| Militia beat Growers, picked at random | 29 of 64 | 25 of 58 | 54 of 122, 44% (36% to 53%) | 40 to 60% |
| Won after falling under half the other's people | 8 of 141 | 1 of 108 | 9 of 249, 4% (2% to 7%) | 15%: **missed** |

No match took more than 20 minutes. In the median match the landing places changed sides 10 times (7 with `beginner`).

**Does giving up cause the missing comebacks?** No. The author played the same 180 tuning matches with the rule as it is, with a
weaker one and with none at all. The same number was won each time, and nobody came back in any of them.

**In plain words.** The river gives both sides something to fight over in nearly every match, and matches end in time. It did
not bring many comebacks. The weakest player loses three matches in four, which is as hard as it should ever get. Fewer colonies
reach a Province than before: 63% in the reviewer's first 120 matches, 84% in step 3.

**What this cannot show:** whether two landing places are fun or too much to watch. Holding more of them does not have to be the reason
for a win, because a stronger army also holds more. No person has played these rules in a test. To repeat the reviewer's part:
`node experiments/smolony/matches.mjs 40 beginner average quick --from 83001`, then `100 beginner --from 84001`.
More details: [experiments/smolony](experiments/smolony/README.md).

## 22. Smolony with packs of shipments

**Why it matters.** Every colony used to draw from the same shipments. Now each side picks one of three packs before the match:
GROWTH, RAID or SIEGE. Harbour also got a new advantage, because Gunners beat it too often: it takes two cards of every
second shipment.

**What we did.** The rules were tuned on other seeds. Then the author played seeds 13001 to 13100 and the reviewer seeds
85001 to 85040, with each player. The author played 330 more matches, on seeds up to 13300, only for the choices between
packs and between Gunners and Harbour. The rules were not changed after that.

| Player | Author | Reviewer | Together (95% range) | Target |
|---|---|---|---|---|
| beginner | 44 of 100 | 16 of 40 | 60 of 140, 43% (35% to 51%) | 25 to 50% |
| average | 73 of 100 | 26 of 40 | 99 of 140, 71% (63% to 78%) | 50 to 70%: **a point above** |
| quick | 82 of 100 | 32 of 40 | 114 of 140, 81% (74% to 87%) | 70 to 90% |

Doing nothing lost all 40 matches.

| Question | Author | Reviewer | Together (95% range) | Target |
|---|---|---|---|---|
| GROWTH beat the other packs, picked at random | 181 of 312 | 14 of 27 | 58% (52% to 63%) | 40 to 60% |
| RAID did | 182 of 326 | 17 of 25 | 57% (51% to 62%) | 40 to 60% |
| SIEGE did | 120 of 328 | 9 of 28 | 36% (31% to 41%) | 40 to 60%: **missed** |
| Gunners beat Harbour, picked at random | 101 of 230 | 14 of 21 | 46% (40% to 52%) | 40 to 60% |
| Militia beat Growers, picked at random | 24 of 56 | 8 of 32 | 36% (27% to 47%) | 40 to 60%: **missed** |
| Took 10 to 15 minutes | 250 of 300 | 95 of 120 | 82% (78% to 86%) | 75% |
| Who held more landing places won | 211 of 300 | 86 of 120 | 71% (66% to 75%) | 55 to 70%: **a point above** |
| Won after falling under half the other's people | 7 of 172 | 6 of 64 | 6% (3% to 9%) | only reported |

No match took more than 20 minutes.

**In plain words.** The new Harbour is now about as good as Gunners, and the weakest player wins more often than before
(25% in step 4). But SIEGE is the worst pack, and Militia the worse of the two first choices. A player who wants to win should
pick GROWTH or RAID.

**What this cannot show:** whether the packs feel different to a person, or whether picking one is fun. No person has played
these rules in a test. To repeat the reviewer's part: `node experiments/smolony/matches.mjs 40 beginner average quick --from 85001`.
More details: [experiments/smolony](experiments/smolony/README.md).

## 23. Three new games: do their ideas matter?

**Why it matters.** Each new game is an old kind of browser game with one new idea. We wanted to know whether that idea changes how
a game goes, or is only decoration. So simulated players played whole games with and without it.

| Game | The idea | With it | Without it | Verdict |
|---|---|---|---|---|
| Second Helping (launch a pudding) | Your earlier throws fly along, and you can hop off them | beginner needs 48 throws to the end, good player 18 | 66 and 23 | It matters |
| Five More Minutes (tower defence) | SNOOZE turns back 30 seconds, and the toys of your first try fight on as ghosts | good player wins 38 of 40, average 25 of 40 | without ghosts 24 and 0 | It matters |
| Underknock (digging) | Lost diggers leave an echo that shows their way and saves air | poor player finishes in 36:33, greedy in 27:55 | 34:31 and 28:06, if echoes save no air | **No measurable difference** |

The first two rows are 40 games for each number, the last one 20. In Underknock the idea stayed because the story is built on it.

**Did it hold on new seeds?** The reviewer played seeds from 7001 on, which the authors had not used:

| Game | Player | Author | Reviewer |
|---|---|---|---|
| Second Helping | beginner reached the end | 40 of 40, median 23:43 | 20 of 20, median 23:05 |
| Second Helping | good player did | 40 of 40, median 15:58 | 20 of 20, median 18:57 |
| Five More Minutes | good player won | 38 of 40 | 19 of 20 |
| Five More Minutes | average player won | 25 of 40 | 13 of 20 |
| Underknock | careful player reached the end | 40 of 40, median 29:42 | 10 of 10, median 28:31 |
| Underknock | poor player did | 40 of 40, median 33:58 | 10 of 10, median 35:04 |

**In plain words.** Two of the three ideas change the game a lot. All three games can be finished by weak and by strong players.

**What this cannot show:** whether any of them is fun. No person has played them, and none has run on a real phone. Details:
[pudding](experiments/pudding/README.md), [snooze](experiments/snooze/README.md), [underknock](experiments/underknock/README.md).

## 24. Take over from here: a game in a link

**Why it matters.** Because the same input always gives the same game, a short list of what was pressed is a whole game. Shooter and
Kettle Clash can now be sent as a link. Whoever opens it sees the game played again and can take the controls at any moment.

| Question | Result |
|---|---|
| Did a game that was taken over end as in the native engine? | 240 of 240 random games in Chromium |
| How long is a link? | About 400 characters for a minute with buttons, up to 1,800 with the mouse held all the time |
| How long does it take to play five minutes again? | 1.6 s for Shooter, 3.7 s for Kettle Clash |
| What do broken, huge and forged links do? | They end in a message. A link only ever becomes numbers, and each is checked |

In the review the browser test failed once while the computer was busy with other work, and passed four of four times alone.

**What this cannot show:** whether it works on a real phone, in Safari or Firefox, or through a chat app. Two people have not tried it
with each other. Old links stop working when the engine or the game changes, and say so. Details:
[experiments/take-over](experiments/take-over/README.md).

## Not proven yet

- That the browser version works on real phones, and that Pong plays well in Safari on
  a Mac.
- That whole matches end the same on Windows and Linux. The engine's tests, some of which compare
  end states with those of our Mac, pass on both, and Pong's too. The tests of the other games run only on Linux.
- That agents do better with Smolcade, in success or in tokens. The last two pilots point the
  other way on tokens. The [benchmark](benchmark/README.md) has not had a full run.
- Whether sprites, the camera and other changes since that pilot help agents. It used an older engine.
