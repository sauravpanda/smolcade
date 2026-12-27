# Measuring Smolony

`games/smolony` is a real-time strategy game of about 10 to 20 minutes a match, too long to judge by
`smolcade test` alone. These scripts play whole matches and time each tick.

    cargo build --release
    node experiments/smolony/matches.mjs 20                       # 20 seeds for each player
    node experiments/smolony/matches.mjs 5 average --minutes      # what happened, by the minute
    node experiments/smolony/matches.mjs 20 quick --from 101      # other seeds

`player.lua` plays by touch only, through the same buttons as a person. `idle` never does
anything, `beginner` acts every 4 seconds, `average` every 1.5 and `quick` every 0.5. The last
two compare the armies before they attack or retreat, and know that a town center is hard to take
before 9:00. `quick` builds a third barracks. All but `idle` become a Township and build farms. In
about half the matches they pick the charter at random, else they choose as the rival does.

After a change of the rules, tune on some seeds and measure on others. Check that no match is a
stalemate, that `idle` always loses, and how often the others win.

On seeds 901 to 940, which were not used for tuning (those were 601 to 710):

| Player | Won | Target | Length | Median | Under 10 min | 10 to 15 | Over 15 |
|---|---|---|---|---|---|---|---|
| idle | 0 of 40 | 0 | 9:42 to 10:00 | 10:00 | 4 | 36 | 0 |
| beginner | 11 of 40 (28%) | 25 to 50% | 10:06 to 20:47 | 12:16 | 0 | 35 | 5 |
| average | **29 of 40 (73%)** | 50 to 70% | 9:37 to 19:01 | 12:26 | 2 | 31 | 7 |
| quick | 30 of 40 (75%) | 70 to 90% | 9:41 to 16:11 | 11:27 | 4 | 34 | 2 |

`average` won more often than intended, and hardly less than `quick`. With 40 matches a share is
accurate to about 15 points, so the order of these two is not certain.

Over the 120 matches without `idle`:

| | Result | Target |
|---|---|---|
| Length of 10 to 15 minutes | 100 (83%) | at least 75% |
| Longest, and ended before 9:00 | 20:47, none | 25:00, under 5% |
| Charters differ: Militia won | 29 of 59 (49%) | 40 to 60% |
| The same, where the player chose at random | 15 of 29 (52%) | |
| Colonies that became a Township | 232 of 240, median 4:25 | |
| Colonies that had a farm | 109 of 240 (45%) | |
| Matches that ended by giving up | 21 (18%) | |
| **Comebacks:** under half the other's people at a minute mark from 5:00 on, and won | 1 of 55 (2%) | 15% by milestone 4 |

So whoever falls under half the other's people is as good as beaten. The rival never chooses at random: it takes Growers when it is not behind in
soldiers, so its side of the charter numbers also shows who was ahead.

A simulated player shows length, balance and errors. It cannot show whether the game is
fun or easy to understand.

`matches.mjs` runs 3 matches at once. Each is `smolcade sim games/smolony --player player.lua --skill
quick`, and the first lines of `player.lua` show how to play one alone.

The numbers above come from before `sim --player`, when the player was a part of `main.lua`. It
decides the same way now, but its random numbers are its own, so single matches differ. Over
seeds 901 to 1000 the average player won 61 of 100 before and 51 after, which chance can explain.

The pictures in `games/smolony/art.png` come from two free packs, named in `games/smolony/ART.md`.
With both in one folder, this puts them in one image and lists them in `game.json`:

    python3 experiments/smolony/art/pack.py <folder>

To time a match:

    cargo run --release --manifest-path experiments/smolony/ticktime/Cargo.toml -- games/smolony 40000 1 experiments/smolony/player.lua average

`crowd.lua` lets 60 units cross the map for ever. It says how to make a game folder of it, to time that instead.

`ticktime.html` does the same in a browser. Its comment says how to open it.
