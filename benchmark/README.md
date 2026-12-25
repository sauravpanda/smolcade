# Smolcade against Phaser

**The question.** Does a small AI model make working games more often, or with
fewer tokens, when it uses Smolcade instead of Phaser?

**Status.** The rig is built and proven with hand-written games. No model has
been run yet, so there is no answer yet.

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
  their corner. Five games use centres, four use corners and one uses a grid.
- **Hidden checks.** The model is told that hidden tests exist, but never sees
  them. They were written before any run. The commit of the run is stored with its
  results.
- **Mixed order.** Attempts run in a fixed random order, so a slow hour hits both
  engines.
- **Only real attempts count.** If the API or the rig fails, the attempt runs
  again. If the model refuses to go on, its game is scored as it stands.

### How Phaser is watched without a screen

Phaser runs in a real Chromium browser that has no window. The rig replaces the
page's clock, so one step is exactly one tick of 1/60 second. It also seeds the
random numbers, sends normal keyboard and mouse events, and reads the picture
Phaser drew. Smolcade is played through its core with the same inputs. Its
picture is drawn from its list of rectangles, where text counts as a solid box.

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

## Tokens and cost

Haiku 5.5 costs $0.10 per million tokens read and $0.50 per million written.
Cached text costs $0.01 to read again and $0.125 to store
([official prices](https://platform.claude.com/docs/en/about-claude/pricing),
read on 24 December 2026).

**This is an estimate, not a measurement.** It assumes 14 replies per attempt,
12,000 tokens written, 8,000 tokens of tool output and three Phaser guides read.

| | Smolcade | Phaser | Both |
|---|---|---|---|
| Tokens in the first prompt | 3,200 | 6,900 | |
| Tokens per attempt | 190,000 | 340,000 | |
| Cost per attempt | $0.010 | $0.014 | |
| **Full run, 400 attempts each** | **75 million, $4** | **138 million, $6** | **213 million, about $10** |

Real use could be three times higher or lower, so plan for **$3 to $30**. The
runner stops at the amount given with `--max-usd`. It can overshoot by the
replies that are already on their way, a few cents at most.

**Why Haiku 5.5.** It is the smallest current Claude model, and small models are
who Smolcade is for. Sonnet 5.6 costs 20 times as much, about $200 for the same
run.

**Pilot first.** One run per game is 20 attempts and about $0.25. It is only for
finding faults in the rig and for replacing the guesses above. Its results are
thrown away. If nearly every attempt succeeds, or nearly every one fails, a
20-point gap cannot show up, and the games need changing before the full run.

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

This takes under a minute and calls no model. On 24 December 2026 everything held:

| What was tried | Smolcade | Phaser |
|---|---|---|
| Correct games that pass every check | 10 of 10 | 10 of 10 |
| Correct games written in a second style | 2 of 2 | 2 of 2 |
| Broken games that fail, on the right check | 11 of 11 | 11 of 11 |

The second style lets the engine move things: velocities in Smolcade, Arcade
Physics in Phaser. It shows that the checks accept more than one way of writing a
game. Each broken game has one small mistake, the same in both engines. They are
listed in [solutions/broken.mjs](solutions/broken.mjs).

It also shows that agent code cannot get out, that the limits work, and that a
whole attempt runs through the real API client against a pretend model.

**Limits of the proof.** The same author wrote the games and the checks. A
correct game that reads a rule differently could still fail. After the pilot,
read every failed check by hand and ask whether the game or the check is wrong.

## Running it

Needs macOS, Node 22 or later, Rust, and Chromium's headless shell. Set
`BENCH_CHROMIUM` to its path if Playwright did not install it.

    cargo build --release                       # in the repository root
    cd benchmark
    cargo build --release --manifest-path driver/Cargo.toml
    npm ci --ignore-scripts
    node prove.mjs                              # free
    node run.mjs --runs 40                      # free, shows the plan

The paid run needs an Anthropic API sign-in: `ant auth login`, or set
`ANTHROPIC_API_KEY`
([how to install `ant`](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)).

    node run.mjs --runs 1 --paid --max-usd 2 --name pilot
    node run.mjs --runs 40 --paid --max-usd 30 --name full

Running a command again continues where it stopped. Everything is kept in
`runs/<name>/`, which is not committed:

- `results.md`: a short table with 95% ranges and the verdict
- `results.json`: every attempt with its checks, tokens, cost and fixes
- one folder per attempt, with the game and the full conversation
