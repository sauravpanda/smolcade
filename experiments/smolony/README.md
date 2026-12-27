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

On seeds from 4001 on, which were not used for tuning (those were 1 to 80):

| Player | Won | Target | Length | Median | Under 10 min | 10 to 15 | Over 15 |
|---|---|---|---|---|---|---|---|
| idle | 0 of 40 | 0 | 10:00 | 10:00 | 0 | 40 | 0 |
| beginner | 13 of 40 (33%) | 25 to 50% | 9:50 to 15:42 | 12:22 | 1 | 36 | 3 |
| average | 67 of 100 (67%) | 50 to 70% | 9:54 to 19:06 | 12:12 | 4 | 81 | 15 |
| quick | 77 of 100 (77%) | 70 to 90% | 9:21 to 16:25 | about 11:00 | 15 | 81 | 4 |

With 40 matches a share is accurate to about 15 points, and with 100 to about 10. `quick` was planned with 40
matches and won 28 of them, exactly 70%, so 60 more were played. An earlier version, with the same rules but without
the last changes to the view and to tapping, had 16, 21 and 31 of 40 on seeds 3001 to 3040.

Over the 240 matches without `idle`, 198 (83%) took 10 to 15 minutes, and the target is 75%. None ended before 9:00
or was a stalemate. Over the 180 of them that `matches.mjs` played (`quick` on seeds 4001 to 4040 only):

| | Result | Target |
|---|---|---|
| Charters differ: Militia won | 39 of 87 (45%) | 40 to 60% |
| The same, where the player chose at random | 21 of 43 (49%) | |
| Matches that ended by giving up | 0 | |
| **Comebacks:** under half the other's people at a minute mark from 5:00 on, and won | 2 of 35 (6%) | 15% by milestone 4 |

So whoever falls under half the other's people is as good as beaten. The rival never chooses at random: it takes
Growers when it is not behind in soldiers, so its side of the charter numbers also shows who was ahead.

## What changed with the larger map

The map went from one screen to 1200 by 1000. The full 1600 by 1440 was tried on 24 seeds for each player. Matches
kept their length (86% in 10 to 15 minutes), but the player won more, and there is more empty land to cross.

Distances and speeds, old and new:

| | Old | New |
|---|---|---|
| Speed of settler, musketeer, pikeman, cavalry | 0.6, 0.6, 0.65, 1.1 | 0.92, 0.92, 1.0, 1.7 |
| Range of the same | 11, 62, 13, 13 | 15, 86, 20, 19 |
| Sight of musketeer, pikeman, cavalry | 90, 80, 90 | 125, 110, 125 |
| Settlers take cover: near home, danger, clear | 160, 80, 120 | 225, 112, 168 |
| Range of the town center's gun | 105 | 145 |
| Musketeers look for a way around when closer than | 160 | 220 |
| How far a soldier follows an enemy | 120 | 170 |
| A soldier goes back to his place when further away than | 30 | 42 |
| Reach of a settler who builds | 11 | 13 |
| Place to retreat to, from the town center, and when it is reached | 40, 60 | 70, 84 |
| Space between units | 9 | 13 |
| Rival: enemies near home, a threat, call back raiders | 170, 110, 150 | 240, 155, 210 |
| Rival: where the army waits, and how far it may stray | 65, 90 | 100, 125 |
| Rival: builds this many cells from the town center | 5 to 13 | 8 to 20 |
| Settlers start this far from the town center, and apart | 30, 11 | 55, 14 |
| Cells of town center, house, barracks, farm | 4x4, 2x2, 3x3, 3x3 | 8x4, 4x2, 4x3, 7x3 |

There is also more far away on the larger map: two pairs of gold and three of berries instead of one and two, and
five forests in each half.

These are not distances. They were changed for the balance, or to stay within the engine's limits:

- Damage to buildings after 9:00 grows with the square of the time, not evenly: 1 + 3 x minutes², before 1 + 4 x
  minutes. This made the long matches shorter without making the short ones shorter still.
- The rival attacks with at most 9 soldiers, before 11, and it may have one soldier more every 135 seconds, before 170.
- A colony may have 10 houses and 6 barracks. Before, there was no limit, and a player with much wood could have
  passed the 1,000 entities of the engine, which ends the match with an error. No simulated match came near it.

## Limits

| | Most | Limit |
|---|---|---|
| Entities in the 100 matches of `quick` | 523 | 1,000 |
| Entities with 60 units and all buildings burning | 733 | 1,000 |
| Work of one tick there | 430,000 | 5,000,000 |
| Work of the tick that makes a map, 200 maps | 1,420,000 | 5,000,000 |

A simulated player shows length, balance and errors. It cannot show whether the game is
fun or easy to understand.

`matches.mjs` runs 3 matches at once. Each is `smolcade sim games/smolony --player player.lua --skill
quick`, and the first lines of `player.lua` show how to play one alone.

To time a match:

    cargo run --release --manifest-path experiments/smolony/ticktime/Cargo.toml -- games/smolony 40000 1 experiments/smolony/player.lua average

`crowd.lua` lets 60 units cross the map for ever. It says how to make a game folder of it, to time that instead.

`ticktime.html` does the same in a browser. Its comment says how to open it.
