# Smolcade against Phaser

**The question.** Does a small AI model make working games more often, or with
fewer tokens, when it uses Smolcade instead of Phaser?

**Status.** The rig works, and a [pilot](#the-pilot) of 20 attempts has run. The
games turned out too easy, so there is no answer yet.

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
| Games | 10, each with both engines |
| Runs | 40 per game and engine, so 800 attempts |
| Limits per attempt | 40 replies, 600,000 tokens, 16,000 tokens per reply |
| Run through | Claude Code, signed in with a claude.ai plan |
| Phaser | 4.3.0, the newest version on 24 December 2026 |

**Tokens** are everything the model reads and writes, added up over all its
replies. Text that is read again from the cache counts each time. A **fix** is
an edit made after `check`, `test` or `sim` reported a failure. The game in the
folder is scored when the attempt ends, even if a limit ended it.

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
- **Same limits and tools.** Both can write, edit, read, `check`, `test`, `sim`
  and open documents.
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
| 30 points better | rule 1 holds | 94% | 98% | 100% |
| equally good | equal, for rule 2 | 30% | 52% | 81% |
| equally good | rule 1 holds, by luck | 0% | 0% | 0% |

**In plain words.** If Smolcade is exactly 20 points better, rule 1 is a coin
flip, whatever the number of runs. Half the time the measured value lands just
below 20. To pass reliably, the true advantage must be well above 20 points.

The number of runs is fixed in advance. Nobody may look at half the results and
decide to stop or go on.

## The pilot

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

## How the checks were tested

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

This rule was committed before any of the new games was written or run.

1. Write 14 harder candidate games. The easy ones above are out.
2. Run each candidate 3 times with each engine, 84 attempts in all.
3. For each game, count how many of its 6 attempts succeed, **with both engines
   added together**.
4. Keep the games where 2, 3, 4 or 5 of the 6 succeed.
5. If more than 10 are left, take the 10 closest to 3 of 6. Ties go by name in
   the alphabet.

`node select.mjs <run>` applies the rule. **It never looks at the difference
between the engines or at the tokens**, so it cannot pick games that suit one of
them. If fewer than 10 games are left, the rule is not loosened.

If a check turns out to be wrong, it is corrected for both engines. The finished
games of all 6 attempts are then scored again. That is fair because the model never
sees the checks. If a description has to change, the 6 attempts are run again.
Pilot attempts never count towards the verdict.

**The price of choosing like this.** The results will describe games of medium
difficulty for this model only. They say nothing about games that nearly always
work or nearly never work. With 6 attempts per game the choice is also rough: a
game that truly works 90% of the time still gets in nearly half the time.

## Tokens and cost

Measured in the pilot, and multiplied. Harder games will need more.

| Size of run | Attempts | Tokens | Time, 2 at once | Same work at API prices |
|---|---|---|---|---|
| Pilot (measured) | 20 | 0.95 million | 6 minutes | $0.11 |
| 10 runs per game | 200 | 9.5 million | 1 hour | $1.10 |
| 20 runs per game | 400 | 19 million | 2 hours | $2.30 |
| 40 runs per game | 800 | 38 million | 4 hours | $4.60 |

The API prices for Haiku 5.5 are $0.10 per million tokens read and $0.50 per
million written. Cached text costs $0.01 to read again and $0.125 to store
([official prices](https://platform.claude.com/docs/en/about-claude/pricing),
read on 24 December 2026).

**With a claude.ai plan none of this is billed.** It uses up part of the plan's
limits instead. The dollars show what the same work would cost through the API.

**How much of the plan is that?** Claude Code reports whole percentages only. The
weekly limit stood at 1% before and after the pilot, so the pilot used less than
about 1 point. 800 attempts would then use less than about 40 points, and probably
far less.

**Why Haiku 5.5.** It is the smallest current Claude model, and small models are
who Smolcade is for.

### The plan's limits

- The runner starts only if Claude Code reports a login with a Pro, Max or Team
  plan. It passes no environment variables on, so no API key can be used.
- At the limit, the run pauses and says when the limit resets. Unfinished attempts
  are thrown away and run again later.
- **It never uses paid extra usage knowingly.** Claude Code reports whether extra
  usage is off. If it is on or unknown, the run pauses at the first warning or at
  80% of a limit.
- Other work with the same plan shares the limits.

## Known biases

| Favours Smolcade | Favours Phaser |
|---|---|
| The games fit what Smolcade can do | Models have seen a lot of Phaser code, and no Smolcade |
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

This takes about five minutes and calls no real model. On 25 December 2026 everything
held:

| What was tried | Smolcade | Phaser |
|---|---|---|
| Correct games that pass every check | 24 of 24 | 24 of 24 |
| Correct games written in a second style | 2 of 2 | 2 of 2 |
| Correct game with the habits seen in the pilot | 1 of 1 | 1 of 1 |
| Broken games that fail, on the right check | 88 of 88 | 88 of 88 |

The second style lets the engine move things: velocities in Smolcade, Arcade
Physics in Phaser. It shows that the checks accept more than one way of writing a
game. Each broken game has one small mistake, the same in both engines. They are
listed in [solutions/broken.mjs](solutions/broken.mjs).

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
pilot found two such cases. After every run, read the failed checks by hand.

## Running it

Needs macOS, Node 22 or later, Rust, Claude Code, and Chromium's headless shell.
Set `BENCH_CHROMIUM` to its path if Playwright did not install it.

    cargo build --release                       # in the repository root
    cd benchmark
    cargo build --release --manifest-path driver/Cargo.toml
    npm ci --ignore-scripts
    node prove.mjs                              # uses no plan and no money
    node run.mjs --runs 40                      # only shows what it would do

Sign in with `claude auth login` and a claude.ai plan. Then:

    node run.mjs --runs 1 --start --name pilot
    node run.mjs --runs 40 --start --name full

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
