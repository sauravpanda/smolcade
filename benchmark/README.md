# Smolcade against Phaser

**The question.** Does a small AI model make working games more often, or with
fewer tokens, when it uses Smolcade instead of Phaser?

**Status.** There is no answer yet. The benchmark has two versions:

- **Version 1** has 24 games. Three pilots showed that they are too easy: 94% of
  the attempts in the [third](#the-third-pilot) succeeded. By the rule fixed before that pilot, there
  is no full run with them. It is frozen.
- **[Version 2](#version-2)** has 14 new and longer games. In its [pilot](#the-pilot-of-version-2) 69% of the
  attempts succeeded, so a full run with all 14 games is allowed. It has not started. One unclear
  sentence in `runner` was corrected, and [6 new attempts](#runner-again-with-one-sentence-corrected) all passed.

## What counts as success

These rules are fixed before any run. Smolcade wins if one of them holds:

1. **More success.** It succeeds at least 20 percentage points more often, and
   the 95% range of the difference stays above zero.
2. **Same success, half the tokens.** It uses at most half as many tokens, the
   95% range stays below equal use, and the success rate is equal. "Equal" means
   the 95% range rules out Smolcade being 10 or more points worse.

If neither holds, the design changes before features are added. `PLAN.md` sets
the 20 points and the half. The ranges and the 10 points were added here, so
that luck alone cannot decide.

## Method

A model gets a written description of a game and builds it with one engine. It
can write files, run the game, read the engine's documents and fix mistakes.
Afterwards, hidden checks play the game. An attempt succeeds only if **every**
check passes.

| Setting | Value |
|---|---|
| Model | `claude-haiku-5-5`, effort `medium` (its default) |
| Games | version 1: too easy for a full run. Version 2: all 14, by the fallback |
| Runs | 20 or 40 per game and engine, see [below](#how-many-runs-are-needed) |
| Limits per attempt | 40 replies, 2,000,000 tokens, 64,000 tokens per reply |
| Run through | Claude Code, signed in with a claude.ai plan |
| Phaser | 4.3.0, the newest version on 24 December 2026 |

**Tokens** are everything the model reads and writes, added up over all its
replies. Text that is read again from the cache counts each time. A **fix** is
an edit made after `check`, `test` or `sim` reported a failure. The game in the
folder is scored when the attempt ends, even if a limit ended it.

One more limit comes from Claude Code: it takes a conversation of about 180,000
tokens. Reaching it also ends the attempt and counts.

### The games

| Game | Uses | What is hard about it |
|---|---|---|
| [catch](games/catch/spec.md) | buttons | lives, random drops, restart |
| [dodge](games/dodge/spec.md) | buttons | bouncing blocks, a timer |
| [breakout](games/breakout/spec.md) | buttons | 10 bricks, aiming, winning |
| [crossing](games/crossing/spec.md) | buttons | one hop per press, cars that wrap around |
| [flappy](games/flappy/spec.md) | one button | gravity, moving gaps |
| [sokoban](games/sokoban/spec.md) | buttons | grid rules, pushing, undoing it all |
| [tictactoe](games/tictactoe/spec.md) | pointer | turns, eight winning lines |
| [memory](games/memory/spec.md) | pointer | shuffling, a one-second wait |
| [whack](games/whack/spec.md) | pointer | two timers, hits and misses |
| [sorter](games/sorter/spec.md) | pointer | dragging and dropping |

**This choice favours Smolcade.** The games need only what Smolcade has today:
rectangles, text, buttons and a pointer. None creates objects during play, and
none needs images, sound, physics or a camera. Phaser is built for those, so the
result says nothing about games that need them. Pong is left out because
Smolcade was designed around it.

### The harder candidates

They need the same few things from the engine: rectangles, text, buttons, a
pointer and a fixed set of objects. They are hard because more rules work
together, the logic is longer, and the edge cases are exact. All of that is
written in the descriptions. The last column is our guess, made before any run.

| Game | What is hard about it | Which engine it might favour |
|---|---|---|
| [merge](games/merge/spec.md) | sliding tiles that merge once, a stone, taking back | neither |
| [draughts](games/draughts/spec.md) | forced captures, chains, kings, draws | Phaser: many squares, made in a loop |
| [reversi](games/reversi/spec.md) | catching in 8 directions, a computer player, passes | Phaser: many squares |
| [mines](games/mines/spec.md) | opening whole areas, flags, opening around a number | Phaser: 63 squares with text |
| [gems](games/gems/spec.md) | swaps, lines, falling, several rounds | Phaser: many squares |
| [kalah](games/kalah/spec.md) | sowing, captures, extra moves, taking back | neither |
| [snake](games/snake/spec.md) | remembered presses, portals, food places | Phaser: a body that grows |
| [stack](games/stack/spec.md) | falling pieces, blocked turns, a held piece | Phaser: 96 squares |
| [chase](games/chase/spec.md) | two ghosts with their own rules, power dots | Phaser: a maze of many parts |
| [bombs](games/bombs/spec.md) | blasts that set off bombs, crates, monsters | Phaser: a maze of many parts |
| [lift](games/lift/spec.md) | direction, doors, passengers, waiting times | Smolcade, a little: only ticks and few things to draw |
| [defend](games/defend/spec.md) | waves, targets, towers that rest, selling | Smolcade, a little: only ticks |
| [invaders](games/invaders/spec.md) | a marching formation, shields, two waves | Phaser: many objects |
| [climber](games/climber/spec.md) | exact jumps, a moving platform, late jumps | Smolcade: its own fixed ticks |

Smolcade must list every object in `game.json`, while Phaser code can make them in
a loop. That is why games with many squares may suit Phaser. All 14 went into
the pilot, whichever engine they might favour.

## Fairness rules

- **Same task.** The description and the general rules are the same for both
  engines, letter for letter. Only the engine's guide and file names differ.
- **Same limits and tools.** Both can write, edit, read, `check`, `test` and `sim`.
  Phaser can also open documents. [All differences](#what-each-engines-agent-gets-to-read) are listed.
- **Phaser gets a good workflow.** It has Phaser's own guides for AI agents, all
  33 of them, with the core one in the prompt. It can also search Phaser's type
  definitions. Its `check`, `test` and `sim` do what Smolcade's do, and report
  mistakes with file and line. Most Phaser projects have no such tools, so this
  makes the test harder for Smolcade.
- **Same way of looking.** Both games must keep a few named values in a global
  `state`. The checks use only that, the input and the picture. One set of checks
  serves both engines.
- **No faking.** The checks also look at the screen, so reporting a ball without
  drawing it fails.
- **Neutral positions.** Phaser places things by their centre and Smolcade by
  their corner. Of the first ten games five use centres, four use corners and one uses a grid. The harder ones mostly use grids.
- **Hidden checks.** The model is told that hidden tests exist, but never sees
  them. They were written before any run. The commit of the run is stored with its
  results.
- **Mixed order.** Attempts run in a fixed random order, so a slow hour hits both
  engines.
- **Only real attempts count.** If the connection, the plan's limit or the rig
  gets in the way, the attempt runs again. If the model refuses to go on, its game is scored as it stands.

### What Claude Code does, and what it adds

Claude Code only carries the messages. All its own tools are off, and the model
gets exactly the tools of the rig. The rig runs them itself, counts every reply
from the usage that Claude Code passes on, and ends the attempt at a limit
without asking for another reply. The user's `CLAUDE.md`, settings, hooks,
memory, skills, plugins and MCP servers stay out.

It adds fewer than 400 tokens to each prompt. **They are the same for both engines**,
and `node prove.mjs runners` prints them in full:

- one line saying that the model is a Claude agent
- the folder (always the same empty one), the system, the model and the date
- the email address of the account. Claude Code has no switch for this. It goes
  only to Anthropic, and the rig does not store it.

It also puts `mcp__bench__` before the name of every tool. A result counts only
if every reply came from the model in the table.

### How Phaser is watched without a screen

Phaser runs in a real Chromium browser that has no window. The rig replaces the
page's clock, so one step is exactly one tick of 1/60 second. It also seeds the
random numbers, sends normal keyboard and mouse events, and reads the picture
Phaser drew. Smolcade is played through its core with the same inputs. Its
picture is drawn from its list of rectangles, where text counts as a solid box whose
colour depends on the text, so that a changed number looks different.

Painting without a graphics card is slow. When many ticks run in a row, every tick
is played in full but only the last one is painted, since nobody can look at the
others. 1,000 ticks with 130 shapes took 20 seconds before and 1.3 seconds now, on a busy computer. 532
pictures from all 38 games were the same both ways. Before this, long tests could hit Phaser's time limit.

A game may have its own function called `step`, `test` or `assert`. Until version 2
this broke Phaser's `test` and `sim` without a hint. None of the attempts in the pilots of version 1 failed for this.

## How many runs are needed?

Take the hardest case, success rates around 50%, such as 60% against 40%.

    attempts per engine = 7.85 × (0.6 × 0.4 + 0.4 × 0.6) / 0.2² = 95

The 7.85 is the usual factor for a 95% range and an 80% chance of noticing. So
**10 runs per game**, 100 per engine, can notice a 20-point difference. For
"equal within 10 points" the same formula gives 393 attempts, about **40 runs
per game**. That is why 40 is the recommendation.

We checked this by making up 4,000 benchmarks for each cell, with a known truth:

| What is true | How often the rig says so | 10 runs | 20 runs | 40 runs |
|---|---|---|---|---|
| 20 points better | there is a difference | 82% | 98% | 100% |
| 20 points better | rule 1 holds | 53% | 51% | 51% |
| 30 points better | there is a difference | 100% | 100% | 100% |
| 30 points better | rule 1 holds | 94% | 98% | 100% |
| equally good | equal, for rule 2 | 30% | 52% | 81% |
| equally good | rule 1 holds, by luck | 0% | 0% | 0% |

**How big should the full run be?** With 10 games of medium difficulty we recommend
40 runs each, 800 attempts. Even 10 runs per game notice a 30-point difference nearly always, and 20
runs a 20-point difference. The 40 are needed for rule 2, which must show that the
engines are equally good. If only the first rule matters, 20 runs are enough.

**With the 14 games of the third pilot** (560 attempts with 20 runs, 1,120 with 40),
made up in the same way:

| What is true | How often the rig says so | 20 runs | 40 runs |
|---|---|---|---|
| Medium games, 20 points better | there is a difference | 99% | 100% |
| Medium games, 20 points better | rule 1 holds | 62% | 61% |
| Medium games, 30 points better | rule 1 holds | 97% | 100% |
| Medium games, equally good | equal, for rule 2 | 76% | 92% |
| Games as easy as in the pilot, equally good | equal, for rule 2 | 98% | 100% |

With games this easy, 20 runs would be enough for rule 2. Rule 1 cannot hold however
many runs there are: if Phaser succeeds more than 80% of the time, nothing can be 20
points better.

**In plain words.** If Smolcade is exactly 20 points better, rule 1 is a coin
flip, whatever the number of runs. Half the time the measured value lands just
below 20. To pass reliably, the true advantage must be well above 20 points.

The number of runs is fixed in advance. Nobody may look at half the results and
decide to stop or go on.

## The first pilot

On 25 December 2026 we ran each game once with each engine, 20 attempts in all.
**These results do not count towards the verdict.** They were for finding faults
and measuring use.

| | Smolcade | Phaser |
|---|---|---|
| Correct games, with the corrected checks | 10 of 10 | 10 of 10 |
| Correct games, as first scored | 9 of 10 | 9 of 10 |
| Tokens per attempt | 39,000 (19,000 to 83,000) | 56,000 (24,000 to 156,000) |
| Tokens in the first prompt | 3,500 | 7,600 |
| Replies per attempt | 3.4 | 3.4 |
| Seconds per attempt | 35 | 45 |

**The games are too easy.** The model usually wrote a whole game in its first
reply. If nearly every attempt succeeds, no engine can be 20 points better, so
rule 1 cannot hold. Rule 2 asks for at most 50% of Phaser's tokens. The pilot
measured 70%, but with one run per game the true value could be anywhere from
about 40% to 120%.

**So the full run should not start with these games.** It needs harder ones,
chosen because the model fails some of them with both engines, never because one
engine does better. Then a new pilot.

### What was changed after the pilot

The only failures were in Breakout, one with each engine. We read both games. Both
follow the description, and the checks were wrong. The game descriptions, the
prompts and the limits did not change.

| Check in Breakout | What was wrong | Change, for both engines |
|---|---|---|
| is won when the last brick is gone | It wanted `over` to be false after a win. The description does not say so, and both games set it to true | `over` is not looked at after a win |
| aims with the part of the paddle that is hit | It missed bounces where the game puts the ball on top of the paddle, because the ball then stays level for one tick. Seen with Smolcade | A level tick is allowed |

Both habits are now part of the proof, in both engines. We read only the games that
failed. Later we also looked for checks that are too kind, see the next section.

## Version 2

Version 1 is everything above and below that speaks of 24 games. It is frozen,
with its results: its games, checks and limits stay as they are. Its prompts are
in commit `54eaf09`, because the engine and its guide have changed since.

Version 2 is a separate set of 14 games. Everything in this section was committed before
the first attempt, except [the pilot](#the-pilot-of-version-2) at its end.

### Why there is a version 2, and what we knew

- Version 1 was too easy: 79 of 84 attempts of the third pilot succeeded, so it
  could not show a difference in success.
- **We also knew the token counts.** In that pilot Smolcade used 30% more
  tokens per attempt than Phaser (156,000 against 120,000).
- Since then Smolcade can create and remove things during play, and its guide
  was rewritten around one complete game. Version 2 measures this newer engine.
  So a better result than in version 1 would come from the engine, the guide and
  the games together, and could not be put down to one of them.

The choice of games does not depend on the token counts:

- The kinds of games were fixed by what version 1 left out: shots, waves,
  things that come and go, scrolling levels, and longer games with several rules
  acting together. Version 1 avoided them, because Smolcade could not create things during play.
- All 14 descriptions were written first and all 14 go into the pilot. None was
  dropped or swapped.
- The selection rule sees only how often a game succeeds, with both engines added
  together. It never sees tokens or the difference between the engines.

One thing cannot be ruled out: the people and the model that wrote the games knew the result
of version 1. That is why each game says which engine it might favour.

### The games of version 2

| Game | What it adds | Might favour |
|---|---|---|
| `barrage` | squads of enemies, shots, things to collect, a boss with three phases | Phaser, slightly |
| `bubbles` | bubbles that pop, fall and are caught, rows that shift | neither |
| `cavern` | a cave four screens wide, jumping, creatures, crates, keys | Phaser, slightly |
| `depths` | two floors, monsters, a bag of items, turn by turn | neither |
| `digger` | falling boulders, monsters, explosions and slime in a scrolling cave | neither |
| `garden` | weeds, animals, prices and rent, played with the pointer | neither |
| `kitchen` | orders, cooking times, a belt and impatient customers | neither |
| `missiles` | rockets that split, chains of blasts, planes, three waves | Phaser, slightly |
| `rally` | a winding road, traffic, oil, ramps and police | Phaser, slightly |
| `rocks` | rocks that break up, edges that join, a visitor that shoots | neither |
| `runner` | a scrolling track, two jumps, ducking, birds and coins | Phaser, slightly |
| `siege` | defenders, attackers in lanes, energy to collect, three waves | neither |
| `sparks` | chain reactions of bursts and sparks, three levels | neither |
| `swarm` | up to about 70 monsters, shots and gems at once, upgrades | Phaser, slightly |

Eight games favour neither engine and six favour Phaser a little. None was
judged to favour Smolcade. Where games lean, it is because Phaser has seen more
of them: display objects with depth, cameras, pools of things.
All games move in fixed steps (`depths` in turns), and most of them in whole squares, so that
a check can say exactly what is right. This leaves out smooth movement and physics, which
help neither `move` in Smolcade nor Arcade Physics in Phaser.

"Favours" is a judgement made before any run, not a measurement. How hard the
games are is a guess as well. They were written for a success rate of 25% to
85%, by having more rules act together. In the [pilot](#the-pilot-of-version-2) it was 69%.

Every value that a check looks at is stated in the description. The descriptions
name no engine and no feature of one.

### The rules of version 2

| Rule | Value |
|---|---|
| What counts as success | the [two rules above](#what-counts-as-success), unchanged |
| An attempt succeeds | only if every hidden check passes, unchanged |
| Limits per attempt | 40 replies, 2,000,000 tokens, 64,000 tokens per reply, unchanged |
| Model | `claude-haiku-5-5`, effort `medium`, unchanged |
| Pilot | 14 games, 3 runs with each engine, 84 attempts |
| Choosing the games | [the rule below](#how-the-games-are-chosen), unchanged: keep games with 2 to 5 successes in 6, both engines together. If more than 10 are left, take the 10 closest to 3, ties by name |
| The fallback | if fewer than 10 are left: all 14 games, if 25% to 85% of all attempts succeeded. Otherwise there is no full run |
| Engine | Smolcade at commit `1c80bde`, Phaser 4.3.0 |

Pilot attempts never count towards the verdict. After the pilot no game, check,
prompt or limit changes, except a check that is proven wrong. It is then
corrected for both engines, and the finished games are scored again.

**The engine is pinned.** The commit is in [lib/engine.mjs](lib/engine.mjs). A run
refuses to start if the engine or `GAMES.md` differs from it. It builds both
programs itself, and stores the commit and the fingerprints of the programs with
the results.

### When the computer is quiet enough

This was written before the pilot. Phaser needs more processor time than Smolcade, so on a
busy computer its commands could hit a time limit, and Smolcade would look better than it is.

**Ready** means all of this, in one look by [lib/ready.mjs](lib/ready.mjs):

- At least 50% of the processor is unused over 10 seconds.
- `check`, `test` (4,000 ticks) and `sim` (4,000 ticks) of the slowest correct games, `depths`,
  `kitchen`, `garden` and `siege`, each finish within 10 seconds in both engines, two at a
  time as in a run. The strictest limit is 30 seconds.

The times alone would not be enough. On a computer with 1% unused the slowest took only 2.2 seconds.

| When | What happens |
|---|---|
| Before the first attempt | three good looks in a row |
| Before every other attempt | one good look. If it fails, no new attempt starts until there are three in a row |
| While waiting | a look every 10 minutes |
| After 3 hours of waiting | the run stops |

No limit is raised, and no other program is touched.

**A command that hits a time limit** is repeated with the same files when the attempt is over
and the computer is ready:

- It finishes: the computer was at fault. The attempt does not count and runs again.
- It hits the limit again: the game is at fault, for example an endless loop. The attempt counts.

This is decided before the game is scored, so nobody knows whether it would have passed. If a hidden
check hits its limit of 120 seconds, the game is scored again on a ready computer, and that result counts.
Every such command is stored with the result, and spoiled attempts are kept in `not-counted`.

A run also pauses at **any** warning about the plan's limits, or when 80% of one is used, even if paid extra usage is off.

| Time limit | Smolcade | Phaser |
|---|---|---|
| `check` and `sim` | 60 seconds for the command | 30 seconds for each part of up to 2,000 ticks |
| `test` | 60 seconds for all tests | 60 seconds for each test |

### What each engine's agent gets to read

Smolcade's guide is now one complete game, Lawn, with its tests. Phaser's agents
now get **the same game written for Phaser, with the same two tests**, in place of
a smaller example. `node prove.mjs fairness` takes both games out of the prompts,
runs them and their tests. The old document about Pong is gone.

| | Smolcade | Phaser |
|---|---|---|
| Example in the prompt | Lawn, complete, in three files | Lawn, complete, in two files |
| Guide in the prompt | `GAMES.md`, the whole manual | our page about the rig, and Phaser's own core guide for AI agents |
| Characters in the system prompt | 5,840 | 14,132 |
| Characters that describe the tools | 1,303 | 2,310 |
| More to open | nothing | `read_docs`: Phaser's 33 guides. `search_api`: its type definitions |
| Stopping at walls | `move`, with an example in the guide | Arcade Physics, with an example of the same length in our page, and Phaser's own guide to it |
| `check` | loads the game and draws the screen as text | the same |
| `test` | a failure shows its line, the tick and `state` | the same |
| `sim` | state, everything on screen, events, printed text, a picture as text | state, everything on screen, the log, a picture as text |
| Letters in the picture | first letter of a thing's name | a letter for each colour, with a list below |
| Advice on how to work | write all files, then `check` and `test` together | the same |
| A mistake in the code | file and line, often with a hint how to fix it | file and line, with the browser's message |

The differences that are left, and whom they may help:

- **Phaser's prompt is much longer.** It is read again in every reply, so it costs tokens.
  Most of it is Phaser's own guide, which we did not shorten. This helps Smolcade
  in the count of tokens. Phaser users would have it too.
- **Phaser has documents to open, and Smolcade has none.** They help with questions,
  and cost tokens only when opened.
- **The model has seen Phaser before**, and has never seen Smolcade.
- **`move` stops at walls at any speed.** Arcade Physics can pass through a thin wall
  when something is very fast. Our page says nothing about this.
- **Smolcade needs one file more**, because it lists its first things in `game.json`.

**43.0 counts as 43.** Smolcade gives the place of a touch as a decimal number, so
a list written as text can say `43.0` where JavaScript writes `43`. The
checks of version 2 read both as the same number, in both engines. It is a matter of
notation, not of play. Without this, Smolcade's agents could fail games they had built correctly.

### Is the example too close to a game?

An example that is close to a game would give its solution away. We compared Lawn
with all 14: driving freely over a field, clearing squares by touching them, and
sowing one with a button. Only `digger` shares anything, since walking into earth
clears it. Its weight lies on falling boulders, monsters, slime and the exit,
none of which are in Lawn. No game had to change. Agents of both engines see Lawn, so
what is left helps both.

The repository also has a platformer and a shooter for Smolcade, in `games/`.
**Agents never see them.** `cavern` and `runner` are of the same kind as the
platformer, and `swarm` and `barrage` of the same kind as the shooter. The rules
differ: ours move in whole squares and fixed steps, with gravity in whole numbers, while those two move
smoothly and use `move`. The games of version 2 were written before these two
came to `main`, and nothing was taken from one to the other.

### How the checks of version 2 were tested

1. The author of a game wrote the description, the checks, a correct game for each engine, and
   broken ones with one small mistake each.
2. **To find unfair checks**, a fresh agent that saw only the description built
   the game in Phaser. Its game was scored, and every failed check was judged
   against the text. The agent also listed what the text left open. Most of these agents also
   listed the names of the files in this folder, but opened none of them.
3. **To find lenient checks**, another agent planted new mistakes in the correct
   games and looked for ones that no check noticed.

| | Found |
|---|---|
| Games built from the description alone | 14 of 14 passed every check, on the first try. They pass the later, stricter checks too |
| Places the text left open | about 100 doubts were listed. Where our games decided something the text did not say, the text now says it. One was a real gap: in `bubbles`, a bubble in the last row when a new row comes |
| New mistakes planted | 168, 12 in each game |
| Caught at once | 100 |
| Got past, although truly wrong | 62. **The checks were too lenient.** 59 of these are caught now |
| Still get past | 3: one in `rocks` (the last life is lost in the very step that clears the last wave) and two in `bubbles` (a falling frozen bubble drawn as a normal one; 1,500 points in the very step that loses the game). Each needs a very long or very rare game |
| Make no difference in any game we could find | 6 |

So a game that passes is very probably right, but not certainly. The agent that built the 14
games is much stronger than the model of the benchmark. We took its success
as a sign that the descriptions are clear. For `runner` [that was wrong](#why-attempts-failed).

These agents worked outside the rig, and none was the small model of the benchmark.

### The pilot of version 2

On 26 December 2026 all 14 games ran 3 times with each engine, 84 attempts, from commit
`bfc52c6`. **These results do not count towards the verdict.**

**With both engines added together, 58 of 84 attempts succeeded (69%, 95% range 59% to 78%).**
The games were written for 25% to 85%, so they are neither too easy nor too hard.

**Seven attempts were stopped by a limit**, all by the same one:

| Limit | Allowed | Attempts stopped, Smolcade | Attempts stopped, Phaser |
|---|---|---|---|
| Tokens in one reply | 64,000 | 4 (`cavern` 3, `rally` 1) | 3 (`cavern` 3) |
| Tokens in one attempt | 2,000,000 | 0 (most used: 675,000) | 0 (352,000) |
| Replies | 40 | 0 (most used: 9) | 0 (5) |

In all seven, the first reply spent 58,600 to 64,000 tokens on thinking, before a game was finished.

**What the rules give.** 7 games fit the first rule, and it needs 10. The fallback holds,
because 69% is between 25% and 85%. So a full run would use all 14 games.

| Successes of 6 | Games |
|---|---|
| 0, does not fit | `cavern`, `runner` |
| 1, does not fit | `missiles` |
| 4, fits | `bubbles`, `siege` |
| 5, fits | `barrage`, `depths`, `rally`, `rocks`, `sparks` |
| 6, does not fit | `digger`, `garden`, `kitchen`, `swarm` |

**Per engine**, averages per attempt with 95% ranges:

| | Smolcade | Phaser | Difference |
|---|---|---|---|
| Correct | 28 of 42, 67% (52% to 79%) | 30 of 42, 71% (56% to 83%) | −5 points (−24 to +15) |
| Tokens | 215,000 (189,000 to 244,000) | 179,000 (163,000 to 195,000) | +36,000 (4,000 to 68,000) |
| Replies | 3.6 (3.2 to 4.0) | 2.9 (2.7 to 3.1) | +0.7 (0.2 to 1.1) |
| Tokens written | 51,000 | 50,000 | |
| Tokens read | 163,000 | 129,000 | |
| Same work at API prices | $0.033 | $0.032 | |

Smolcade used 120% of Phaser's tokens (102% to 140%). In the third pilot of version 1 it was 130%.
The games differ, so this does not show that the engine got better.

**What this suggests, without being a verdict.** Neither success rule is in sight. Rule 1
needs 20 points more success, and rule 2 half the tokens.

**Phaser's longer prompt explains none of the gap.** It is 4,262 tokens longer, and is read again in
every reply. With 2.9 replies that is about 12,000 tokens per attempt, on Phaser's side. Without it the gap
would be about 48,000 tokens and not 36,000. Both engines write about the same amount. Smolcade needs more replies,
and each reply reads everything before it again.

#### Did a busy computer change the result?

No sign of it. None of the 258 commands (145 with Smolcade, 113 with Phaser) hit a time limit, so no attempt was repeated or
left out. Of 143 looks at the computer, 94 were good. In those the slowest command took 1.5 seconds
with Smolcade and 1.3 with Phaser.

- **The run stopped twice after 30 attempts, through a fault of ours.** During a look the browser could not start within
  30 seconds, and the rig stopped instead of waiting. No attempt was running and none was lost.
- The run was not changed. A script outside the repository started it again when the computer was ready.
  [lib/ready.mjs](lib/ready.mjs) is corrected now, and `prove.mjs` tests it.
- **The wait was a little over the limit.** The last good look was at 05:24 and the next at 08:25 (UTC), about
  1.5 minutes more than 3 hours. The script checked the time only after a bad look, and this one was good.

#### Why attempts failed

We read all 26 failures. **No check was found wrong, so no check, game, prompt or limit has changed.** For the 19
that were not cut off, we corrected only the mistakes named here in a copy. All 19 copies then pass every check.

| Cause | Attempts |
|---|---|
| A reply that was too long | 7 |
| An unclear sentence in a description | 6 (`runner`, 3 with each engine) |
| A mistake in the game | 13 (Smolcade 7, Phaser 6) |

**`runner` failed 6 times because of our wording.** A bird can be jumped on "in either square of the runner
and also while `safe` is above 0". We meant "even while". All six games read it as one more condition.
Another part of the same description gives the rule without it, so the check is right, but the sentence is at fault.

The mistakes in the games:

| Game | Mistake |
|---|---|
| `barrage`, Phaser | the outline of the shield is 1 pixel too large |
| `bubbles`, once with each engine | a blaster that has popped does not explode in its turn |
| `depths`, Phaser | the stairs do not put the player on the stairs of the other floor |
| `missiles`, 3 with Smolcade and 2 with Phaser | a blast hits the rocket it has just cracked, or keeps the old speed for the parts, or bases are drawn at the wrong height |
| `rocks`, Smolcade | the mark on the ship is hidden under it, because things are drawn in the order of their names |
| `siege`, once with each engine | one step too late, or things that are gone still count in the same step |
| `sparks`, Smolcade | old dots stay when the next level starts |

Two more sentences were misread, in `missiles` ("The same n holds for rockets that start lower") and in
`bubbles` ("This is also done if the bubble stuck in row 11"). Neither decided an attempt alone.

#### Are the checks too kind?

We found no sign of it, in three ways:

- We read four passing games in full next to their descriptions: `swarm` and `garden` with
  Smolcade, `kitchen` and `rally` with Phaser. All follow the rules.
- We looked at pictures of 12 passing games. Everything asked for is there.
- We played all 58 passing games against our own model of the rules in new games, with five new seeds. None
  differed. `digger` and `rally` play a fixed list of buttons, so there we changed buttons at random, eight times.
  Many of those `rally` games ended early, so its later part got less new testing.

This covers the rules more than the drawing, and it cannot prove that no gap is left.

#### Before a full run

- **`cavern` and `runner` say nothing about the engines as they were in this pilot**: 0 of 6, one through a
  limit and one through our wording. With the fallback they are 2 of the 14 games.
- `runner` has been [corrected and run again](#runner-again-with-one-sentence-corrected). `cavern` stays as it is.
- **The run has to start from a commit with the pinned engine**, for example `c369bdd`. The engine on `main` is newer
  now, so the rig refuses to run there.
- **The plan may be too small.** The weekly limit went from 8% to 14% in the first part and stayed at 15% in
  the second. So the pilot used at most about 7 points, with all other work in that time. A full run with 14 games
  could then use up to about 47 points with 20 runs, and 93 with 40.

### Runner again, with one sentence corrected

This part was committed before any new attempt.

**What changed.** One sentence in the description of `runner`, about jumping on a bird:

| | Text |
|---|---|
| Before | "... in either square of the runner **and also while `safe` is above 0**, the bird is gone, this scores 10, and the runner bounces (see part 3)." |
| Now | "... in either square of the runner, the bird is gone, this scores 10, and the runner bounces (see part 3), **whether `safe` is above 0 or not**." |

**Why.** In the pilot all 6 `runner` games failed. All six had read the old text as one more condition.
The rule itself, the checks, the solutions and every other game stay the same.

**What runs.** `runner` only, 3 attempts with each engine, with the same engine commit, prompts,
limits and rule for a quiet computer.

**What happens with the result**, fixed now:

- It is reported next to the old one and never replaces it. The 58 of 84 stays as it is.
- It does not change the games of a full run. With `runner` there would be at most 8 games for the first
  rule, which needs 10. Between 58 and 64 of 84 is 69% to 76%, so the fallback gives all 14 games either way.
- The description is not changed again. If attempts still fail because of wording, we stop and say so.
- `cavern` stays as it is, with its 0 of 6.

**The result**, on 26 December 2026, from commit `c369bdd`:

| `runner` | Smolcade | Phaser | Together |
|---|---|---|---|
| Pilot, old sentence: correct | 0 of 3 | 0 of 3 | 0 of 6 (0% to 39%) |
| New attempts, corrected sentence: correct | 3 of 3 | 3 of 3 | 6 of 6 (61% to 100%) |
| Pilot: tokens per attempt | 167,000 | 123,000 | 145,000 |
| New attempts: tokens per attempt | 122,000 | 111,000 | 116,000 |

- **The sentence was the cause.** Nothing else changed, and all six new games treat birds as we meant it. We read
  that part in all six, and one game of each engine in full. Both follow the description.
- No attempt was stopped by a limit, no command hit a time limit, and every look found the computer quiet.
- **`runner` is now easy for this model.** It says little about the difference between the engines.
  6 of 6 does not fit the first rule either, so the fallback still gives all 14 games.
- With 3 attempts per engine, the token numbers are too rough to compare.
- The weekly limit stayed at 15%.

### Why Smolcade needs more replies

In the pilot, Smolcade's agents used 3.6 replies and 215,000 tokens per attempt, and Phaser's 2.9 and 179,000.
We looked for the reason in the stored attempts: the 84 of the pilot and the 6 new ones of `runner`. No model ran again.

**In short.** The largest part of the gap is a second look after everything has passed: Smolcade's agents take one more often.
More than half of the gap comes from only two long attempts. Errors from the engine explain about a tenth.
The engine on `main` changes none of this.

**How we counted.** `node replies.mjs` lists what each reply did, read and wrote, in
[replies.md](replies.md). An attempt's tokens are the sum over its replies, so the gap splits up exactly. The script finds
the cause of a reply by fixed rules, from what happened just before. Where only reading could tell, the answer is in
[replies-read.json](replies-read.json): the cause of 3 replies, and what was wrong with each of the 33 wrong tests.

**What we read.** In all 90 attempts, every reply between the first and the last, 114 in total: what the agent said and
changed, and every error it got. We read the two longest attempts from start to end, without the games' code. The agents'
thinking is not stored, so their reasons are what they said.

#### Where the 36,000 tokens come from

The pilot, per attempt. "S" is Smolcade and "P" is Phaser. The last column leaves out the two longest attempts of Smolcade:

| Cause of the reply | Replies, S and P | Tokens, S | Tokens, P | Gap | 95% range of the gap | Gap without two attempts |
|---|---|---|---|---|---|---|
| A second look with `sim`, though all had passed | 30 and 17 | 42,600 | 26,100 | **+16,500** | 4,300 to 28,500 | +13,000 |
| A wrong test by the agent | 19 and 13 | 28,000 | 18,100 | +9,900 | −3,500 to 24,300 | +2,000 |
| Tests run one reply after `check`, not with it | 10 and 7 | 14,500 | 10,200 | +4,300 | −4,400 to 12,900 | +1,800 |
| An error from the engine | 3 and 0 | 4,200 | 0 | **+4,200** | 1,300 to 7,200 | +4,400 |
| One more test, or all run again, though all had passed | 6 and 4 | 10,200 | 6,200 | +4,000 | −4,300 to 12,600 | +500 |
| A wrong call of a tool | 1 and 0 | 1,600 | 0 | +1,600 | 0 to 4,700 | +1,600 |
| The text picture was hard to read | 1 and 0 | 1,400 | 0 | +1,400 | 0 to 4,100 | +1,400 |
| The first reply, which writes the game | 42 and 42 | 56,900 | 60,400 | −3,500 | −4,900 to −2,000 | −3,800 |
| The closing message | 38 and 39 | 55,200 | 58,000 | −2,700 | −6,400 to 500 | −4,300 |
| **Together** | 150 and 122 | 214,600 | 179,000 | **+35,600** | 4,000 to 68,000 | +16,600 |

Every reply after the first reads about 60,000 tokens again, however small it is. So the number of replies decides, not their size.
Most of that is read from the cache, which is cheap: at API prices the gap is about 3%, not 20%.

**What is common and what is not:**

- **Two attempts make up more than half of the gap**: `rally-smolcade-02` (675,000 tokens, 9 replies) and
  `digger-smolcade-03` (514,000, 7 replies). Without them the gap is 16,600 tokens. Leaving out only Smolcade's longest is kind
  to Smolcade. Without the two longest of each engine it is 24,600.
- A typical attempt differs little: the median is 191,000 tokens with Smolcade and 182,000 with Phaser.
- **The second look is common.** Of the attempts that were not cut off, 28 of 38 with Smolcade had one, and 16 of 39 with
  Phaser. The errors from the engine are few: 3 attempts against none.
- The other causes are too rare or too uneven to say that the engines differ.
- **The new `runner` attempts add little.** Their gap of 11,100 tokens comes from one Smolcade attempt, with one wrong
  test and one second look.

#### What the causes look like

- **The second look.** A typical agent says: `check` and `test` pass, now a longer simulation to catch crashes in the later parts.
  **None of the 47 led to a change in a game**, and 11 of the 44 games they looked at were wrong. One other `sim`
  was useful: it ran beside a test in `rally-smolcade-02` and showed a car hidden under the road.
  We do not know why Smolcade's agents look more often. Both guides say the same about `sim`: "If you need a closer look".
  The model may trust an engine less that it has never seen, but that is a guess.
- **Wrong tests.** The game was right, and the test expected something wrong. In 29 of 33 cases one reply
  repaired it, so the messages help enough. Two mistakes came with one engine only. With Smolcade, 4 replies in 3 attempts repaired tests
  that forgot that Lua's lists start at 1. With Phaser, 8 repaired tests that went on where the last test had ended, although our page says
  that each starts a fresh game. One Phaser agent changed its game to please a wrong test.
- **The error from the engine** is the same each time: `if entities[name] == nil then create(...)`. Asking for a name that does not
  exist is an error in Smolcade. The guide does not say so where it explains `entities`. The message mentions `exists` only
  if something was removed before. All three agents repaired it in one reply.
- **The text picture** uses the first letter of a name. With 480 squares called `cell0_0` and so on, every
  square is a `c`. Two of the three `digger` agents were puzzled. One spent a reply on it, and one ran an extra `sim` beside its tests.
- **No missing feature** caused a reply, and no Phaser agent opened a document. Smolcade has none to open.

#### Game by game

| Game | Replies, S | Replies, P | Gap in tokens | What it mostly comes from |
|---|---|---|---|---|
| `rally` | 4.3 | 2.7 | +122,600 | one attempt: wrong tests, and a second look that the agent misread |
| `rocks` | 4.3 | 2.7 | +108,200 | second looks, tests run apart, one wrong call |
| `digger` | 4.7 | 3.0 | +88,800 | wrong tests, mostly in one attempt, and the picture |
| `barrage` | 5.0 | 3.7 | +74,500 | more tests and second looks, one engine error |
| `missiles` | 4.7 | 3.7 | +65,400 | two engine errors, more tests |
| `depths` | 4.7 | 3.7 | +48,900 | wrong tests: lists from 1, and counting characters |
| `runner` | 3.0 | 2.3 | +43,600 | one wrong test and one second look more |
| `bubbles` | 3.3 | 2.7 | +34,200 | one wrong test, run apart |
| `swarm` | 3.3 | 2.7 | +32,900 | second looks: 3 against 0 |
| `kitchen` | 3.3 | 3.0 | −2,300 | second looks, against tests run apart with Phaser |
| `cavern` | 1.0 | 1.0 | −4,300 | all cut off in the first reply |
| `sparks` | 3.0 | 3.0 | −8,600 | nothing stands out |
| `garden` | 2.3 | 2.3 | −37,600 | Phaser wrote more, and ran tests apart once |
| `siege` | 3.0 | 4.3 | −67,700 | Phaser's wrong tests, and tests run apart |

With three attempts each, one long attempt changes a row a lot.

#### Is this still so on `main`?

Yes. `node replies.mjs --replay` ran all 152 `check`, `test` and `sim` commands of Smolcade's agents again, with their files of that
moment, on the engine of `50ed4ac`. **All end the same way, with the same errors and the same failed tests.**

- The error about unknown names and the letters in the picture are as they were.
- `layer` now puts a car above a road without renaming it. That is easier, but would not have saved a reply here.
- Several files, sprites, the camera, `sim --player` and the `state` fix touch none of these causes.
- **The guide has grown** from 5,100 to 7,900 characters, and is read in every reply. We estimate about 1,100 tokens
  more per reply and 4,000 per attempt, also for games that use none of it. We have not measured this.

#### What we recommend

Nothing is changed yet. The savings are tokens per attempt with Smolcade, for this model and games of this size.
They overlap, so they must not be added up. "At most" is counted. The rest is our judgement.

| | Change | Saves | Evidence | Helps |
|---|---|---|---|---|
| 1 | `check` also plays a few thousand ticks with random buttons and touches, and says so: "no crash in 3,000 ticks of random play" | 10,000 to 20,000, at most 42,600 | 30 second looks in 28 of 42 attempts. In 20 the agent said it was looking for crashes or errors | any game |
| 2 | `check` also runs `tests.lua` if it is there | about 9,000, at most 14,500 | 10 attempts ran the tests one reply later. In 6 of them that was all the reply did | any game |
| 3 | Say in the guide and in every such error: a name that does not exist is an error, so ask `exists("name")` first | at most 4,200 | 3 of 42 attempts, the same line each time | any game that creates things when needed |
| 4 | `sim` shows things with similar names in one line, as it already does for hidden ones | 1,000 to 2,000, at most 3,000 | its output costs 3,000 when it is read again, against 800 with Phaser. In `rally` most of it is 128 squares of road | any game with a grid |
| 5 | A letter for each colour in the text picture, with a list below, as our Phaser tool does | at most 1,400 | 1 reply, and 1 more `sim`, both in `digger` | any game with a grid, but the evidence is thin |

- **Number 1 is the least certain.** It takes away the reason that agents give, and they may look again all the same.
- **Changes 1 and 2 raise a question of fairness.** We wrote the `check` of Phaser ourselves. If it gets
  the same, Phaser's agents save as well, and the gap closes less. That must be decided before a new benchmark.
- **We advise against a note that Lua's lists start at 1.** It could save up to 6,600, but the evidence is 3 attempts in `depths` and `digger`,
  whose descriptions count rows from 0. That would tune the guide to our games.
- **None of this reaches half of Phaser's tokens**, which the second success rule asks for. Without any second
  look or engine error, and with Phaser unchanged, Smolcade would still use about 168,000 against 179,000.
- Any of these changes needs a new engine commit, and so a new benchmark. We chose them after seeing these games, so
  a fair test of them should use other games.

## How the checks of version 1 were tested

Before the second pilot, every check was tested in both directions, for the first
ten games and the 14 new ones.

**Do they reject correct games?**

- Each check was compared line by line with its description. No check looks at a
  value that the description does not state.
- Fresh AI agents wrote each new game in both engines. They saw only the
  description and the engine's guide, not the checks. All 28 games pass every check.
- That work found one real fault: Mines promised 10 mines, but one layout had 9.
  It also found rules that could be read in two ways, which are now stated.

**Do they accept wrong games?**

- Two other agents planted 70 mistakes in the 14 new games, before reading the
  checks. The checks missed 29 of them. After new checks were added, all 70 are
  noticed, in both engines.
- We read games that passed the first pilot and planted 27 mistakes in copies of
  them. The old checks missed 25. The new ones miss 1.
- All 20 games of the first pilot still pass, so its result does not change.
- Games that passed the second pilot showed five more gaps, [listed
  below](#what-was-changed-after-the-second-pilot).

Most gaps were of three kinds: something not reset in a new game, a number or
object on the screen that no longer changed, and rules tried in only one place.
The first ten games got these extra checks, the same for both engines:

| Game | Now also checked |
|---|---|
| catch | the score starts again at 0, and the text changes with it |
| dodge | blocks 1 and 3 are dangerous too, the player is put back, the text changes |
| breakout | the ball after a miss, that the brick that was hit disappears, lives after a win |
| crossing | cars 2 to 4 are dangerous too, cars and score are put back, no hop when over |
| flappy | the score starts again at 0 |
| sokoban | the number of moves on the screen changes, a pushed box is redrawn |
| tictactoe | a win with the ninth mark, clearing by a touch beside the board, X and O look different |
| memory | different numbers look different, a card is turned back |
| whack | touches just beside the mole, the score starts again at 0, the texts and the mole change |
| sorter | drops and touches just outside, `b` resets the mistakes, colours, blocks lie above bins |

**What the checks still cannot see.** They compare pictures and cannot read. A
number that is wrong but changes at the right moment passes, and so does a game
that writes X for both players in two colours. They also ignore extra things that
the description does not mention.

## How the games are chosen

The first rule was committed before any of the new games was written or run. The
fallback was added after the second pilot and before the third.

1. Write 14 harder candidate games. The easy ones above are out.
2. Run each candidate 3 times with each engine, 84 attempts in all.
3. For each game, count how many of its 6 attempts succeed, **with both engines
   added together**.
4. Keep the games where 2, 3, 4 or 5 of the 6 succeed.
5. If more than 10 are left, take the 10 closest to 3 of 6. Ties go by name in
   the alphabet.

`node select.mjs <run>` applies the rule. **It never looks at the difference
between the engines or at the tokens**, so it cannot pick games that suit one of
them.

**The fallback.** If fewer than 10 games are left, look at all 14 games and both
engines together:

- If 25% to 85% of all attempts succeeded, use **all 14 games**, without choosing.
- Otherwise there is no full run.

**After the third pilot nothing changes any more**: no game, check, prompt or limit.
The only exception is a check that is proven wrong.

If a check turns out to be wrong, it is corrected for both engines. The finished
games of all 6 attempts are then scored again. That is fair because the model never
sees the checks. If a description has to change, the 6 attempts are run again.
Pilot attempts never count towards the verdict.

**The price of choosing like this.** With the first rule, the results will describe games of medium
difficulty for this model only. They say nothing about games that nearly always
work or nearly never work. With 6 attempts per game the choice is also rough: a
game that truly works 90% of the time still gets in nearly half the time.

## The second pilot

On 25 December 2026 all 14 candidates ran 3 times with each engine, 84 attempts.
**These results do not count towards the verdict either.**

**With both engines added together, 18 of 84 attempts succeeded (21%).** It was 23
before the checks were [corrected](#what-was-changed-after-the-second-pilot).

| Game | Successes of 6 | As first scored | |
|---|---|---|---|
| merge | 5 | 5 | fits |
| reversi | 4 | 4 | fits |
| gems | 3 | 4 | fits |
| kalah | 3 | 3 | fits |
| lift | 3 | 3 | fits |
| snake | 0 | 2 | does not fit |
| mines, stack | 0 | 1 | do not fit |
| bombs, chase, climber, defend, draughts, invaders | 0 | 0 | do not fit |

**Only 5 games fit the rule, and 10 are needed.** The rule was not loosened, and
the list of games for the full run was not changed.

### Why attempts failed

**60 of the 66 failures were stopped by the limit of 16,000 tokens for one
reply.** Thinking counts towards it. Each of those attempts ended in its first
reply, while the model was still thinking or had written only part of its files.
No finished game was scored.

| | Both engines | Smolcade | Phaser |
|---|---|---|---|
| Attempts | 84 | 42 | 42 |
| Stopped by the reply limit | 60 | 32 | 28 |
| Finished their game | 24 | 10 | 14 |
| Finished and correct | 18 | 7 | 11 |
| Finished and correct, as first scored | 23 | 9 | 14 |

So this pilot mostly measured whether the model gets its first reply done within
16,000 tokens, not whether it can make the game. **Neither the chosen games nor
the difference between the engines can be trusted.** The limit also treats the
engines differently: all 10 Smolcade attempts that finished had first asked for a
document, which splits the work into two replies. No Phaser attempt did that. The
model itself allows 128,000 tokens per reply
([official limits](https://platform.claude.com/docs/en/models/haiku-5-5/overview),
read on 25 December 2026).

The other six failures are real mistakes. We read each one. In two of them, both
made with Smolcade, squares hide what should be seen, because Smolcade draws in the
order of the names. Its guide says so.

### What was changed after the second pilot

No correct game was rejected. A fresh AI agent also read 8 of the 23 games that had
passed and played them next to our solutions. **Four of the 8 broke a rule of their
description**, so the checks were still too kind. The descriptions, prompts and
limits did not change, so no attempt had to be run again. All finished games were
scored again with `node rescore.mjs pilot-2`. The first results are kept.

| Game | Now also checked, for both engines | Why | Games that fail now |
|---|---|---|---|
| gems | the selected gem is marked anywhere on the board, not only in a corner | "mark the selected one". In one game most marks were hidden | 1 Smolcade |
| stack | the well can be seen | "Draw the well". One game drew only the pieces | 1 Smolcade |
| snake, chase, lift, defend, invaders | the button for a new game is held down while the game ends, and must not start one | "does nothing during a game". Two snake games started again at once | 2 Phaser |
| snake, chase | a direction still held at the start of a new game is forgotten | "Directions pressed after the end are not remembered" | the same 2 |
| mines | `b` still held at the start of a new game changes nothing | "`b` do nothing" after the end, "A new game starts in open mode" | 1 Phaser |

**The changes about held buttons mostly hit Phaser.** Its usual way of reading a key
keeps an old press until someone asks for it. The descriptions state these rules
plainly, so they stay.

**This lowered the number of games that fit from 6 to 5**, since Snake fell from 2 to
0.

## What was settled before the third pilot

All of this was committed before the run, and is the same for both engines. The
second pilot is ignored for choosing games.

**Limits.**

| Limit | Before | Now | Why |
|---|---|---|---|
| Tokens in one reply | 16,000 | 64,000 | It stopped 60 of 84 attempts |
| Tokens in one attempt | 600,000 | 2,000,000 | Later replies read the first one again. With first replies 48,000 tokens longer, 3 of the 24 finished attempts would have gone over 600,000 |
| Replies | 40 | 40 | No attempt in either pilot needed more than 10 |

Claude Code really allows 64,000 tokens in one reply for this model. We asked for a
list that is longer, and the answer was cut at exactly 64,000 tokens. With a shorter
list it wrote 32,316 tokens and finished.

**The rule about buttons** now stands in the task for all games. A press counts only
at the moment the button goes down. A press made when it does nothing is not
remembered, even if the button is still held later, unless the description says so.
Before, the descriptions only implied this, and the checks for it failed 3 Phaser
games. We compared the rule with every line about buttons in all 24 descriptions.
None contradicts it. Snake and Chase say themselves which presses they remember, and
that none after the end count.

**The other checks added after the second pilot** were compared with the text too.
Two descriptions now say plainly what is checked: in Gems the mark can be seen on
every square, and in Stack the well can be seen while it is empty. No check had to
be dropped.

## The third pilot

On 25 December 2026 all 14 games ran again, 3 times with each engine, 84 attempts.
**These results do not count towards the verdict either.**

**With both engines added together, 79 of 84 attempts succeeded (94%).** It was 76
(90%) before one check was [corrected](#the-check-that-was-wrong).

**No limit stopped an attempt.** All 84 finished.

| Limit | Allowed | Most that was used |
|---|---|---|
| Tokens in one reply | 64,000 | 37,204 |
| Tokens in one attempt | 2,000,000 | 435,631 |
| Replies | 40 | 12 |
| Conversation in Claude Code | about 180,000 tokens | 56,195 |

**The rule says: no full run.** Only 4 games fit the first rule, and 10 are needed:
snake, lift and defend with 5 of 6, and draughts with 4 of 6. The other ten succeeded
6 times of 6. The fallback needs 25% to 85% of all attempts, and 94% is above that.
Before the correction, 90% was above it too.

| | Smolcade | Phaser |
|---|---|---|
| Correct | 40 of 42 | 39 of 42 |
| Tokens per attempt | 156,000 | 120,000 |
| Replies per attempt | 5.0 | 3.8 |
| Seconds per attempt | 112 | 107 |

**What this suggests, without being a verdict.** Haiku 5.5 makes games of this kind
with both engines, so rule 1 cannot hold with them. Only rule 2, half the tokens,
could. Here Smolcade used 30% more tokens than Phaser, not half as many.

### Why attempts failed

We read all 8 failures. Three were not failures, see below. The other five are real,
and the descriptions state each rule plainly:

| Game | Mistake |
|---|---|
| defend, Smolcade | the path covers the enemies, because of the order of the names |
| draughts, once with each engine | in a chain, `quiet` goes to 0 at the end and not "at once" |
| lift, Phaser | the riders are not listed "in the order they got in" |
| snake, Phaser | `a` pressed during a game starts a new one after it ends |

We did not play the 76 games that passed next to our own, as we did after the second
pilot. Some may still break a rule that no check covers.

### The check that was wrong

All three Phaser games of Defend draw the empty places as a line around the square.
The check looked only at the middle 16 by 16 pixels and said that no place was drawn.
The description asks only to "draw the places". The check now looks at the whole
square, for both engines. `prove.mjs` has a correct game drawn like this and a broken
one without places. All games were scored again with `node rescore.mjs pilot-3`, and
the first results are kept.

**This helped only Phaser**, which went from 36 to 39. No other result changed, and
the rule gives the same answer either way. Nothing else changed after the pilot.

## Tokens and cost

The pilots are measured. The full runs are estimates. For version 1 they come from the third pilot: 138,000
tokens and 54 seconds per attempt, with 2 at once. **They are not planned any more.** For version 2 they come
from its own pilot: 197,000 tokens and 107 seconds per attempt, with 2 at once and without waiting for a quiet computer.

| Size of run | Attempts | Tokens | Time, 2 at once | Same work at API prices |
|---|---|---|---|---|
| First pilot (measured) | 20 | 0.95 million | 6 minutes | $0.11 |
| Second pilot (measured) | 84 | 4.2 million | 51 minutes | $0.80 |
| Third pilot (measured) | 84 | 11.6 million | 75 minutes | $1.40 |
| 10 games, 20 runs | 400 | 55 million | 6 hours | $6.70 |
| 10 games, 40 runs | 800 | 111 million | 12 hours | $13.30 |
| 14 games, 20 runs | 560 | 77 million | 8.5 hours | $9.30 |
| 14 games, 40 runs | 1,120 | 155 million | 17 hours | $18.60 |
| Pilot of version 2 (measured) | 84 | 16.5 million | 2.5 hours without the waiting | $2.74 |
| Version 2, 14 games, 20 runs | 560 | 110 million | 17 hours | $18.30 |
| Version 2, 14 games, 40 runs | 1,120 | 221 million | 33 hours | $36.50 |

The API prices for Haiku 5.5 are $0.10 per million tokens read and $0.50 per
million written. Cached text costs $0.01 to read again and $0.125 to store
([official prices](https://platform.claude.com/docs/en/about-claude/pricing),
read on 24 December 2026).

**With a claude.ai plan none of this is billed.** It uses up part of the plan's
limits instead. The dollars show what the same work would cost through the API.

**How much of the plan is that?** Claude Code reports whole percentages only. The
weekly limit went from 1% to 2% during the third pilot. So 84 attempts used somewhere
between almost nothing and 2 points, together with any other work at that time. For 14
games of version 1, 20 runs would use at most about 13 points and 40 runs about 27. Version 2
uses [more](#before-a-full-run).

**Why Haiku 5.5.** It is the smallest current Claude model, and small models are
who Smolcade is for.

### The plan's limits

- The runner starts only if Claude Code reports a login with a Pro, Max or Team
  plan. It passes no environment variables on, so no API key can be used.
- At the limit, the run pauses and says when the limit resets. Unfinished attempts
  are thrown away and run again later.
- **It never uses paid extra usage knowingly.** Claude Code reports whether extra
  usage is off. Whether it is or not, the run pauses at the first warning or at 80% of any limit.
- Other work with the same plan shares the limits.

## Known biases

| Favours Smolcade | Favours Phaser |
|---|---|
| The games of version 1 fit what Smolcade could do then | Models have seen a lot of Phaser code, and no Smolcade |
| Its guide is shorter, which saves tokens in every reply | It gets better test tools than Phaser users normally have |
| Keeping values in `state` is already its style | It has far more documents to read |
| Speeds are given in pixels per tick first | |
| Its authors made the benchmark | |

Also:

- Models know Phaser 3 better than Phaser 4, and may mix them up. Phaser's core
  guide lists the differences.
- Ten games are few. The report therefore gives a second, wider range for other
  games like these.
- One model says little about others.
- A Claude model helped write the checks, and a Claude model is tested. Both
  engines are affected alike.
- The checks look at whether things are drawn, not whether text is readable or
  the game is fun.

## Keeping agent code in its folder

| Layer | What it does |
|---|---|
| Tools | The model has no shell. It can write only two or three fixed file names |
| Engine | Lua in Smolcade has no file or network functions. Phaser code runs in a web page |
| macOS `sandbox-exec` | Blocks all network use, all writing outside a scratch folder, and reading of user files, other than the attempt and the program being run |
| Clean start | Programs get no environment variables, so no API keys |

Endless loops are stopped: at once in Smolcade, after 30 to 60 seconds in Phaser.

**Not covered.**

- Code can still read system files outside `/Users`, such as `/etc`.
- There is no limit on memory or processor use, only on time.
- Chromium's own sandbox is off, because macOS cannot put one inside another. A
  hole in Chromium would still leave `sandbox-exec` in the way.
- Apple calls `sandbox-exec` deprecated. It works on macOS 27.
- The rig refuses to run on other systems.

## Proof that the rig works

    node prove.mjs

This calls no real model. It took 2 minutes and 32 seconds on a Mac with 10 cores that other
programs kept busy. The aim was 90 seconds, and **that has not been reached**. The proof needs about
8 minutes of processor time, spread over all cores, so a quiet computer should be faster. We have
not measured that. On 26 December 2026 it took 1 minute and 48 seconds, and everything held:

| What was tried | Smolcade | Phaser |
|---|---|---|
| Correct games of version 1 that pass every check | 24 of 24 | 24 of 24 |
| Correct games of version 2 that pass every check | 14 of 14 | 14 of 14 |
| Correct games written in a second style | 2 of 2 | 2 of 2 |
| Correct games with the habits seen in the pilots | 2 of 2 | 2 of 2 |
| Broken games of version 1 that fail, on the right check | 94 of 94 | 94 of 94 |
| Broken games of version 2 that fail, on the right check | 153 of 153 | 153 of 153 |

A broken game is played only against the check that must notice it. If it crashes
instead of playing wrongly, that does not count. `node prove.mjs siege` proves one game.

The second style lets the engine move things: velocities in Smolcade, Arcade
Physics in Phaser. It shows that the checks accept more than one way of writing a
game. Each broken game has one small mistake, the same in both engines. They are
listed in [solutions/broken.mjs](solutions/broken.mjs), and for version 2 in `solutions/<game>/broken.mjs`.

It also shows that agent code cannot get out. Whole attempts then run through the
real Claude Code, and through the API client, against a pretend model on the same
computer. They show that:

- the model gets our prompt letter for letter, and exactly our tools
- a home folder with planted instructions, hooks, skills, agents and MCP servers
  changes nothing, although the same folder does reach the model without our
  settings
- the limits on replies and tokens hold, without one reply too many
- a reply from another model does not count
- only a claude.ai plan is accepted, and no API key is passed on or sent
- reaching the plan's limit pauses the run, and never counts as a failed game

**Limits of the proof.** One AI model wrote the descriptions, the checks and the
games. A correct game that reads a rule differently could still fail. The first
pilot found two such cases, the third one more. After every run, read the failed checks by hand.

## Running it

Needs macOS, Node 22 or later, Rust, Claude Code, and Chromium's headless shell.
Set `BENCH_CHROMIUM` to its path if Playwright did not install it.

    cargo fetch                                 # in the repository root, once; run.mjs builds both programs itself
    cd benchmark
    cargo fetch --manifest-path driver/Cargo.toml
    npm ci --ignore-scripts
    node prove.mjs                              # uses no plan and no money
    node run.mjs --runs 40                      # only shows what it would do
    node run.mjs --runs 3 --games v2            # the pilot of version 2, also only shown

Sign in with `claude auth login` and a claude.ai plan. Then:

    node run.mjs --runs 1 --start --name pilot
    node run.mjs --runs 40 --start --name full
    node rescore.mjs pilot                      # after a check was corrected
    node select.mjs pilot-2                     # which games fit the rule
    node run.mjs --runs 3 --games v2 --start --name v2-pilot
    node replies.mjs                            # what each reply of the pilot did, and why

Run it on a quiet computer. On a very busy one a correct game can hit a time
limit: a command of the agent may take 30 seconds. The hidden checks wait 120 seconds.

Two attempts run at a time; `--parallel` changes that. Running a command again
continues where it stopped. That needs the same commit and the same version of
Claude Code. To keep an older version, set `BENCH_CLAUDE` to its path.

Everything is kept in `runs/<name>/`, which is not committed:

- `results.md`: a short table with 95% ranges and the verdict
- `results.json`: every attempt with its checks, tokens, fixes and model
- `plan.json`: how full the plan's limits were at the start and at the end
- one folder per attempt, with the game and the full conversation

The API still works, and bills every token: `node run.mjs --runs 40 --paid
--max-usd 30 --name full-api`. Results from the two must not be mixed.
