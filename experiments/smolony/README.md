# Measuring Smolony

`games/smolony` is a real-time strategy game of about 10 to 15 minutes a match, and never over 20, too long to judge by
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

On seeds 10001 to 10100, which were not used for tuning (those were 1 to 120):

| Player | Won | Target | Length | Median | Under 10 min | 10 to 15 | Over 15 |
|---|---|---|---|---|---|---|---|
| idle (40 seeds) | 0 of 40 | 0 | 10:00 | 10:00 | 0 | 40 | 0 |
| beginner | 43 of 100 | 25 to 50% | 10:32 to 20:00 | 13:49 | 0 | 74 | 26 |
| average | 57 of 100 | 50 to 70% | 10:08 to 18:52 | 13:39 | 0 | 88 | 12 |
| quick | 79 of 100 | 70 to 90% | 9:36 to 17:43 | 13:16 | 1 | 88 | 11 |

With 100 matches a share is accurate to about 10 points. On 80 of the tuning seeds, with the same rules, the three
won 34, 66 and 84%. The rules were not changed after the fresh seeds were played.

Over the 300 matches without `idle`:

| | Result | Target |
|---|---|---|
| Took 10 to 15 minutes | 250 (83%), none under 9:00 or over 20:00 | 75%, none over 20:00 |
| Town centers that fell without an attack | 0 of 275 | 0 |
| The attack that took a town center lasted | 20 to 84 s, median 22 | median 20 s or more |
| Health of that town center when it began | median 43% | |
| Matches that ended at 20:00, because the time was up | 1 (0.3%) | under 3% |
| Matches that ended by giving up | 24 (8%) | |
| Soldiers trained: musketeer, pikeman, cavalry, ranger | 33, 32, 17, 18% | 10 to 45% each |
| The same, by the player only | 31, 41, 13, 15% | |
| The same, by the rival only | 36, 21, 21, 22% | |
| Matches with a blockhouse | 246 (82%): the player's in 183, the rival's in 192 | half |
| Charters differ: Militia won | 92 of 178 (52%) | 40 to 60% |
| The same, where the player chose at random | 44 of 75 (59%) | |
| **Comebacks:** under half the other's people at a minute mark from 5:00 on, and won | 1 of 89 (1%) | 15% by milestone 4 |

So whoever falls under half the other's people is as good as beaten. The rival never chooses its charter at
random: it takes Growers when it is not behind in soldiers, so the charter numbers also show who was ahead.

Step 2 as it was first had 4 comebacks in 48 (8%). What made them rarer is not clear. On seeds 1 to 40, with one rule
taken away at a time:

| | Comebacks |
|---|---|
| The rules as they are | 1 of 39 |
| Groups do not wait for their slowest | 1 of 36 |
| Idle soldiers do not answer attacks on their town | 2 of 34 |
| Neither | 0 of 33 |

So neither of these two rules explains it. Nor does the wear: comebacks were already 0 of 47 before it and before the stronger rival.
The numbers are small, and part of the 8% may have been luck.

## What a play-test changed

Claude played seed 1 by taps, with time stopped while it thought, and lost at 11:23. Before is version 1 (main) and step 2 as it was first, on seeds 1 to 40 with three
players. After is on the same seeds.

| | main | step 2 before | after |
|---|---|---|---|
| A town center fell less than 30 s after it last had 90% health | 51 of 114 | 32 of 117 | 0 of 110 |
| Goods unused at 8:00, player and rival (medians) | 709, 751 | 682, 832 | 711, 912 |
| Goods unused at 10:00, player and rival (medians) | 699, 765 | 595, 742 | 619, 770 |
| First berry bush empty (median) | 3:04 | 3:04 | 3:55 |
| All berries near home empty (median) | 8:07 | 7:53 | 9:34 |

- **The siege.** However many attack, a town center loses at most its health in 45 seconds. That alone made matches too
  long: 70% took 10 to 15 minutes, and some half an hour, because both sides could hold out and repair. So from 9:00
  on nobody can repair a town center, and each wears down by itself, as fast as from full health to none in 8 minutes, but
  never below 50%. Only an attack takes one.
- **The last attack.** What a town center has when an attack begins lasts at least 20 seconds, so a worn one does not fall at once.
- **The last battle.** From 13:00 on town centers no longer shoot. The rival attacks the town center with 5 soldiers or more,
  whatever the enemy has, keeps no guards at home and does not retreat. It gets nothing for free. The simulated players do the same.
  With town centers that still shoot, and attacks by 8 or more, 13% of matches on seeds 41 to 80 were not over at 20:00, else 2%.
- **The end at 20:00.** If both town centers still stand, the one with more health wins, and then the colony with more people.
  A message and a countdown say so from 18:30 on.
- An earlier version let worn town centers fall by themselves from 14:00 on. About one in six fell with nobody attacking (20 of 118 on
  seeds 41 to 80). The 29% that was written here was counted wrong: it missed short attacks.
- **The rival** trains up to 14 settlers (before 13), and sooner. It may have one soldier more every 105 seconds, before 130. It does not
  attack with fewer than 0.7 times the enemy's soldiers. Without this the players won too often after the changes below.
- **Same for both sides:** idle soldiers near home answer an attack on their town. A group waits for its slowest. Settlers go on to the
  next unfinished building, and repair for 1 wood per 10 health once nobody has hit the building for 10 seconds.
- **Unused goods did not become fewer.** The simulated players never pile up as much as Claude did in that match, with 1,700 food and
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
| Entities in the 100 matches of `quick` | 544 | 1,000 |
| Entities with 60 units and all buildings burning, 4 maps | 760 | 1,000 |
| Work of one tick there | 440,000 | 5,000,000 |
| Work of one tick in the 100 matches of `quick` | 610,000 | 5,000,000 |
| Work of the tick that makes a map, 300 maps | 1,500,000 | 5,000,000 |

A simulated player shows length, balance and errors. It cannot show whether the game is
fun or easy to understand.

`matches.mjs` runs 3 matches at once, or as many as `AT_ONCE=6` in front of the command says. Each is `smolcade sim games/smolony --player player.lua --skill
quick`, and the first lines of `player.lua` show how to play one alone.

To time a match:

    cargo run --release --manifest-path experiments/smolony/ticktime/Cargo.toml -- games/smolony 40000 1 experiments/smolony/player.lua average

`crowd.lua` lets 60 units cross the map for ever. It says how to make a game folder of it, to time that instead.

`ticktime.html` does the same in a browser. Its comment says how to open it.
