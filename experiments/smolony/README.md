# Measuring Smolony

`games/smolony` is a real-time strategy game of about 10 to 17 minutes a match, too long to judge by
`smolcade test` alone. These scripts play whole matches and time each tick.

    cargo build --release
    node experiments/smolony/matches.mjs 20                       # 20 seeds for each player
    node experiments/smolony/matches.mjs 5 average --minutes      # what happened, by the minute
    node experiments/smolony/matches.mjs 20 quick --from 101      # other seeds

`player.lua` plays by touch only, through the same buttons as a person. `idle` never does
anything, `beginner` acts every 4 seconds, `average` every 1.5 and `quick` every 0.5. The last
two compare the armies before they attack or retreat, and know that a town center is hard to take
before 9:00. `quick` builds a third barracks. All but `idle` become a Township and build farms, a foundry and blockhouses. In
about half the matches they pick the charter at random, else they choose as the rival does.

After a change of the rules, tune on some seeds and measure on others. Check that no match is a
stalemate, that `idle` always loses, and how often the others win.

On seeds 9001 to 9100, which were not used for tuning (those were 1 to 120):

| Player | Won | Target | Length | Median | Under 10 min | 10 to 15 | Over 15 |
|---|---|---|---|---|---|---|---|
| idle (40 seeds) | 0 of 40 | 0 | 10:00 | 10:00 | 0 | 40 | 0 |
| beginner | 48 of 100 | 25 to 50% | 10:26 to 16:42 | 13:30 | 0 | 79 | 21 |
| average | **72 of 100** | 50 to 70% | 9:57 to 16:37 | 13:38 | 2 | 74 | 24 |
| quick | 77 of 100 | 70 to 90% | 9:38 to 15:35 | 12:16 | 3 | 87 | 10 |

`average` misses its target by 2 points. With 100 matches a share is accurate to about 10 points. On 80 of the tuning
seeds, with the same rules, the three won 38, 65 and 85%. The rules were not changed after the fresh seeds were played.

Over the 300 matches without `idle`:

| | Result | Target |
|---|---|---|
| Took 10 to 15 minutes | 240 (80%), none under 9:00 or over 16:42 | 75%, none over 25 |
| Soldiers trained: musketeer, pikeman, cavalry, ranger | 33, 32, 17, 18% | 10 to 45% each |
| The same, by the player only | 31, 42, 13, 14% | |
| The same, by the rival only | 35, 20, 22, 23% | |
| Matches with a blockhouse | 244 (81%): the player's in 192, the rival's in 180 | half |
| Charters differ: Militia won | 89 of 161 (55%) | 40 to 60% |
| The same, where the player chose at random | 46 of 74 (62%) | |
| Matches that ended by giving up | 20 (7%) | |
| Town centers that fell in the siege without an attack at the end | 82 of 280 (29%) | |
| **Comebacks:** under half the other's people at a minute mark from 5:00 on, and won | 1 of 79 (1%) | 15% by milestone 4 |

So whoever falls under half the other's people is as good as beaten. The rival never chooses its charter at
random: it takes Growers when it is not behind in soldiers, so the charter numbers also show who was ahead.

## What a play-test changed

A person played seed 1 and lost at 11:23. Before is version 1 (main) and step 2 as it was first, on seeds 1 to 40 with three
players. After is on the same seeds.

| | main | step 2 before | after |
|---|---|---|---|
| A town center fell less than 30 s after it last had 90% health | 51 of 114 | 32 of 117 | 0 of 112 |
| Goods unused at 8:00, player and rival (medians) | 709, 751 | 682, 832 | 711, 912 |
| Goods unused at 10:00, player and rival (medians) | 699, 765 | 595, 742 | 619, 770 |
| First berry bush empty (median) | 3:04 | 3:04 | 3:55 |
| All berries near home empty (median) | 8:07 | 7:53 | 9:34 |

- **The siege.** However many attack, a town center loses at most its health in 45 seconds. That alone made matches too
  long: 70% took 10 to 15 minutes, and some half an hour, because both sides could hold out and repair. So from 9:00
  on nobody can repair a town center, and each wears down by itself, from full health to none in 8 minutes. Until 14:00 this
  stops at 20%, so that it usually takes an attack to win. By about 17:00 every match is over. If both would fall at once, the colony
  with more people wins. The siege is announced a minute before, and from 9:00 on the screen shows the health of both.
- What that costs: a town center that is already worn falls fast. The last attack took 12 seconds in the median, on a town center
  with 29% of its health. In 29% of the falls nobody was attacking at the end.
- **The rival** trains up to 14 settlers (before 13), and sooner. It may have one soldier more every 105 seconds, before 130. It does not
  attack with fewer than 0.7 times the enemy's soldiers. Without this the players won too often after the changes below.
- **Same for both sides:** idle soldiers near home answer an attack on their town. A group waits for its slowest. Settlers go on to the
  next unfinished building, and repair for 1 wood per 10 health once nobody has hit the building for 10 seconds.
- **Unused goods did not become fewer.** The simulated players never pile up as much as the person did, who had 1,700 food and
  1,280 wood. Nothing in the game takes goods from a colony that has all its people.

## Foundry, ranger and blockhouse

What differs from the plan, and why:

| | Plan | Now | Why |
|---|---|---|---|
| Ranger: speed | 0.65 | 1.0 | The larger map. The other soldiers became faster by the same share |
| Ranger: range | 88 | 108 | The larger map would make it 122. But at 122 and at 114 rangers could shoot at a blockhouse without being shot at, and beat pikemen in half the fights |
| Ranger: damage | 14 | 13 | Changed together with the range, so that pikemen clearly beat it |
| Blockhouse: range | 95 | 132 | The larger map |
| Foundries | no limit | at most 3 | The engine's limit of 1,000 entities |
| The rival builds a blockhouse after | losing a building or 3 settlers | 2 alarms, or losing a building | By losses it built one in 3% of the matches. There is one alarm in 10 seconds while its settlers or buildings are hit |
| Militia: more health | 8% | 10% | Militia won only about 35% of the tuning matches where the charters differ |

Fights in the open for about 900 goods a side, which are also tests: rangers beat musketeers, and lose to pikemen and
to cavalry. One blockhouse, attacked by 8 musketeers, falls after about 43 seconds and takes 3 of them. 8 pikemen lose
nobody. 5 cavalry lose one. 7 rangers do not take it.

The rival pays the same as the player, and gets nothing for free. It may have one soldier more every 105 seconds, and 5 more while at least 3 enemy soldiers stand at its door. Small raids leave blockhouses alone.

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
- The rival attacks with at most 9 soldiers, before 11, and it may have one soldier more every 135 seconds (now 105), before 170.
- A colony may have 10 houses, 6 barracks and 3 foundries. Before, there was no limit, and a player with much wood could have
  passed the 1,000 entities of the engine, which ends the match with an error. No simulated match came near it.

## Limits

| | Most | Limit |
|---|---|---|
| Entities in the 100 matches of `quick` | 535 | 1,000 |
| Entities with 60 units and all buildings burning, 4 maps | 760 | 1,000 |
| Work of one tick there | 440,000 | 5,000,000 |
| Work of one tick in the 100 matches of `quick` | 540,000 | 5,000,000 |
| Work of the tick that makes a map, 300 maps | 1,480,000 | 5,000,000 |

A simulated player shows length, balance and errors. It cannot show whether the game is
fun or easy to understand.

`matches.mjs` runs 3 matches at once, or as many as `AT_ONCE=6` in front of the command says. Each is `smolcade sim games/smolony --player player.lua --skill
quick`, and the first lines of `player.lua` show how to play one alone.

To time a match:

    cargo run --release --manifest-path experiments/smolony/ticktime/Cargo.toml -- games/smolony 40000 1 experiments/smolony/player.lua average

`crowd.lua` lets 60 units cross the map for ever. It says how to make a game folder of it, to time that instead.

`ticktime.html` does the same in a browser. Its comment says how to open it.
