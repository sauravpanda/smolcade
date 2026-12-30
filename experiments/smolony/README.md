# Measuring Smolony

`games/smolony` is a real-time strategy game of about 10 to 15 minutes a match, and never over 20, too long to judge by
`smolcade test` alone. These scripts play whole matches and time each tick.

    cargo build --release
    node experiments/smolony/matches.mjs 20                       # 20 seeds for each player
    node experiments/smolony/matches.mjs 5 average --minutes      # what happened, by the minute
    node experiments/smolony/matches.mjs 20 quick --from 101      # other seeds

`player.lua` plays by touch only, through the same buttons as a person. `idle` never does
anything, `beginner` acts every 4 seconds, `average` every 1.5 and `quick` every 0.5. The last
two compare the armies before they attack or retreat, know that a town center is hard to take
before 9:00, and in the siege attack once they have 2 guns and an escort. `quick` builds a third barracks and
attacks nobody before 8:30. All but `idle` become a Township and then a Province, and build farms, a foundry, blockhouses
and siege guns. In about half the matches they pick both charters and the upgrades at random, else by a rule: when
ahead in soldiers Growers and Gunners, when behind Militia and Harbour. The rival picks its charters at random.

In half the matches they pick a random pack of shipments. In the others `beginner` takes RAID, `average` GROWTH and `quick` SIEGE,
which fit how they play. The rival always picks at random.

All but `idle` send soldiers to the landing places from 2:30 on. `average` and `quick` send the whole army while they have at
least as many soldiers as the rival, and else 3. They take a landing place on the way to an attack, and let shipped soldiers
land there. `beginner` always sends everybody.

After a change of the rules, tune on some seeds and measure on others. Check that no match is a
stalemate, that `idle` always loses, and how often the others win.

On seeds 13001 to 13100, which were not used for tuning (those were 1 to 120) and were played once:

| Player | Won | Target | Length | Median | Under 10 min | 10 to 15 | Over 15 |
|---|---|---|---|---|---|---|---|
| idle (40 seeds) | 0 of 40 | 0 | 10:00 to 10:51 | 10:00 | 0 | 40 | 0 |
| beginner | 44 of 100 | 25 to 50% | 10:07 to 20:00 | 14:13 | 0 | 66 | 34 |
| **average** | **73 of 100** | 50 to 70% | 10:22 to 20:00 | 13:28 | 0 | 94 | 6 |
| quick | 82 of 100 | 70 to 90% | 9:32 to 18:26 | 12:07 | 7 | 90 | 3 |

With 100 matches a share is accurate to about 10 points. On the 120 tuning seeds the three won 40, 63 and 83%, with 50 wood less on one
card. Neither the rules nor the players were changed after the fresh seeds were played.

Over the 300 matches without `idle`:

| | Result | Target |
|---|---|---|
| Took 10 to 15 minutes | 250 (83%), none under 9:00 or over 20:00 | 75%, none over 20:00 |
| A landing place was taken, in the median match | 11 times, 9 of them from the other side | from the other side 3 times or more |
| Who held more of the landing places won | 211 (70%) | 55 to 70% |
| Soldiers shipped to a landing place, by the player and by the rival | 210 and 159 times | |
| Charters differ: Militia won, player chose at random | 24 of 56 (43%) | 40 to 60% |
| Median Province | 8:08, reached by 398 of 600 colonies (66%) | |
| Matches with a siege gun | 253 (84%) | |
| Siege guns did half or more of the damage to a town center that fell | 137 of 227 (60%) | |
| Free choices of an upgrade: powder, points, tools | 26, 21, 53% (step 4: 21, 18, 61%) | |
| Goods unused at 10:00, player and rival (medians) | 546, 397 | |
| Town centers that fell without an attack | 0 of 227 | 0 |
| The attack that took a town center lasted | 21 to 64 s, median 28 | median 20 s or more |
| Matches that ended at 20:00, because the time was up | 5 (2%) | |
| Matches that ended by giving up | 68 (23%) | |
| Trained: musketeer, pikeman, cavalry, ranger, siege gun | 32, 32, 19, 13, 4% | |
| Comebacks: under half the other's people at a minute mark from 5:00 on, and won | 7 of 172 (4%) | only reported |

Holding more landing places does not have to be the reason for a win: a stronger army also holds more.

## Packs of shipments and the harbour (step 5)

A colony picks one of three packs of 6 cards before the match. An offer shows 3 cards of its pack, or all that are left, and a used card
returns when all have been used. Three simple rules keep an offer from being empty or stuck:

- A card that cannot be used yet (by the number of the shipment, or because it needs a Township or a Province) is not offered.
- When only such cards are left, the used ones return at once. Each pack has at least 3 cards that are always open.
- When there is no room for the people or the building of a card, it brings their price in goods instead.

| Pack | Cards |
|---|---|
| GROWTH | 250 food; 300 wood; 3 settlers; a farm; 3 musketeers; 400 food and 200 gold (from the 4th shipment) |
| RAID | 200 gold; 250 food; 2 cavalry; 3 pikemen; 2 rangers; 3 cavalry (from the 5th) |
| SIEGE | 400 wood; 300 gold; 3 pikemen; 3 musketeers; a blockhouse; a gun and 2 pikemen (needs a Province) |

With the amounts of the plan RAID won 57 of 80 matches (71%) against the other two on seeds 1 to 60, GROWTH 41% and SIEGE 40%. So RAID brings less now, SIEGE more, and GROWTH a little
less food. With GROWTH a colony saves for its Township with 3 soldiers, not 5.

**SIEGE is still too weak.** On the last tuning run (360 matches, seeds 1 to 60) the packs were level, on fresh seeds they are not. The fresh
numbers are from seeds 13001 to 13100 where the player picked at random, and from 600 more matches on seeds 13101 to 13300 where it always did:

| Won against the other two | Tuning | Fresh | Target |
|---|---|---|---|
| GROWTH | 88 of 172 (51%) | 181 of 312 (58%) | 40 to 60% |
| RAID | 82 of 160 (51%) | 182 of 326 (56%) | 40 to 60% |
| **SIEGE** | 86 of 180 (48%) | 120 of 328 (37%) | 40 to 60% |

The fresh shares are accurate to about 5 points. Seeds from 13191 were added after a first look, to measure Harbour more closely, with the same
rules; before that GROWTH had 61% and SIEGE 33%. Tuning stopped there, so that the fresh seeds stay an honest check. The next thing to try
would be a stronger SIEGE, because its best card needs a Province, which a third of the colonies never reach.

**Harbour** used to make shipments 30% cheaper, and Gunners beat it about 6 times in 10. Now every second shipment, beginning with the second as a Province,
lets it take two of the three cards. In copies of the game where the provinces always differ, with random packs and charters:

| Harbour | Gunners won |
|---|---|
| two cards of every shipment | 12 of 59 (20%), tuning seeds, provinces at random |
| two cards of every second one, beginning with the first | 108 of 283 (38%), the same, six versions of the packs and the rival (27 to 58%) |
| **two cards of every second one, beginning with the second** | 67 of 153 (44%), tuning seeds |
| the same, **fresh seeds 13101 to 13300** | 101 of 230 (44%, accurate to 6 points; target 40 to 60%) |

The rival has at most 10 settlers now (before 11), and one more soldier every 100 seconds (before 160). It is a little slower at first and
stronger later, which helps a slow player more than a quick one.

## Plans: how the rival plays

What sets how the rival plays is one table, `PLAN` in `games/smolony/rival.lua`, with a comment for each number. Each side has its own copy
in `state.sides[team].brain.plan`. A plan decides what to do and when. It never gives goods, and the rules stay the same.

    Rival.set_plan(RIVAL, { first_wave = 4, peace = 180 * 60, party = { size = 2 }, charter = "militia" })
    Rival.set_plan(PLAYER, { guns = 0, upgrades = { "points", "powder" } }, true)

The second argument has only what differs from `PLAN`. A wrong name or kind is an error. `true` lets the rival's code play that side, also the
player's. In tests it is `smolony.set_plan`. Times are in ticks, 60 a second. To play two plans against each other, each on both sides:

    node experiments/smolony/duel.mjs "first_wave = 4, peace = 180 * 60" "guns = 0" 20

A script for `--player` cannot change a plan, because it only sees a copy of the game. So `duel.mjs` makes a copy of the game folder.

A plan may also fix what is chosen at random without it: `pack`, `charter`, `province`, `favourite` (the soldier it trains when it has
nothing to answer) and `upgrades` (a list, the first is made first; without it, the one for the soldiers it has many of).

## River, fords and landing places

The river winds from the upper edge to the lower one. Nobody walks in it but at its two fords, and shots cross it. Nothing can be
built in the river or near a ford. There is a landing place in the middle of each ford:

| | |
|---|---|
| To take it | soldiers within 75, and none of the other side, for 8 seconds in a row |
| It gives | 30 gold and 30 shipment points a minute, until the other side takes it |
| Shipped soldiers | go ashore there if its owner chose that. When it is lost, they come home again. Settlers always come home |

- **The rival** sends 3 soldiers to a landing place from 2:30 on, if one more stays at home. They stay to hold it. They leave when
  more enemies are there, or when its town is attacked. The next group waits 40 seconds. Its attacks go by way of a ford and
  gather there. When both sides sent soldiers again at once, a place changed hands 34 times in one match.
- In step 4 it had at most 11 settlers, before 14, and one soldier more every 160 seconds, before 105. With the old numbers `quick` won 45
  to 58% of the tuning matches.
- **No path from town to town** is drawn any more, only from both towns to both fords. Looking for a way around the river took
  too much of the work that one tick may do.

**The rule for giving up is not why there are no comebacks.** The same 180 matches (seeds 1 to 60, before the last changes to
the rival) were played with three rules:

| A colony with too few people for 45 seconds gives up | Comebacks | Won by the three players |
|---|---|---|
| under a third from 9:15 on, under half from 12:00 on (the rule) | 0 of 94 | 16, 32, 37 of 60 |
| under a third from 9:15 on | 0 of 97 | 16, 32, 37 of 60 |
| never | 0 of 98 | 16, 32, 37 of 60 |

The winners did not change. The rule only ends lost matches sooner, so it was kept.

## Gunners and Harbour before the packs (steps 3 and 4)

**Two tries to make Gunners weaker changed nothing.** Few matches have a random choice and different provinces, and in "all
matches" half the players take Gunners when they are ahead. So copies of the game were played where the provinces always differ, on
seeds 1 to 80 with three players, half of the matches with Gunners for the player and half for the rival:

| | Gunners won | Siege guns made, Gunners and Harbour | Shipments, Gunners and Harbour |
|---|---|---|---|
| The rules as they are | 213 of 361 (59%) | 3.4, 2.4 | 9.9, 11.7 |
| Guns cost and take 15% less, not 25% | 223 of 363 (61%) | 2.8, 2.3 | 10.0, 11.7 |
| Shipments need 40% fewer points, not 30% | 227 of 360 (63%) | 3.4, 2.4 | 10.1, 12.8 |

Each share is accurate to about 5 points, so the three are the same. The rules were left as they are. One or two more shipments
do not seem to help a colony win. Why is not known.

With the river, the rules as they are gave Gunners 141 of 235 (60%), accurate to about 6 points. Nothing was tuned.

**How large a gap can be made up.** In 100 matches of `quick` in step 3, by how many people the smaller colony had for each one
of the larger, at a minute mark from 9:00 on:

| The smaller colony had | It still won |
|---|---|
| 80% or more | 41 of 86 (48%) |
| 65 to 80% | 21 of 74 (28%) |
| 50 to 65% | 8 of 45 (18%) |
| under half | 1 of 29 (3%) |

So a small gap can be made up and a large one cannot.

## Province, siege guns and upgrades

What differs from the plan, and why:

| | Plan | Now | Why |
|---|---|---|---|
| Siege gun: range | 120 | 150, from the edge of the building | The larger map. It is more than the blockhouse (132) and the town center (145) |
| Walls | none | Soldiers do 70% of their damage to a town center, and at most 40% of what it can lose in any time (50% in the last battle) | A town center cannot lose its health in less than 45 seconds. In the siege soldiers alone reached that, so guns changed nothing |
| Siege guns of one side | no limit | the rival and the simulated players make at most 3 | See above. A person may make more |

The stricter the walls are for soldiers, the more the guns do, but the longer matches last. On the tuning
seeds guns did half the damage or more in 43 to 70% of the sieges, depending on this.

- The rival pays the same as the player for the Province, upgrades and guns, and gets nothing for free.
- Both keep two places for people free for the next gun. Before, soldiers filled them all and no gun could be made.
- While they save for something, they train only from what is left over. Before, they trained nothing, and goods piled up.
- Cavalry and rangers do twice their damage to a siege gun, and it shoots at buildings before anything else.

## What a play-test changed (step 2)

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
- **The rival** trains up to 14 settlers (before 13, now 10), and sooner. It may have one soldier more every 105 seconds, before 130 (now 100). It does not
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

The rival pays the same as the player, and gets nothing for free. It may have 5 soldiers more than usual while at least 3 enemy soldiers stand at its door. Small raids leave blockhouses alone.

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
- The rival attacks with at most 9 soldiers, before 11, and it may have one soldier more every 135 seconds (now 100), before 170.
- A colony may have 10 houses, 6 barracks and 3 foundries. Before, there was no limit, and a player with much wood could have
  passed the 1,000 entities of the engine, which ends the match with an error. No simulated match came near it.

## Limits

| | Most | Limit |
|---|---|---|
| Entities in 40 matches of `quick` | 582 | 1,000 |
| Entities in whole matches with 60 people, siege guns and all buildings burning, 8 maps | 897 | 1,000 |
| Work of one tick there | 500,000 | 5,000,000 |
| Work of one tick in 40 matches of `quick` | 520,000 | 5,000,000 |
| Work of the tick that makes a map, 1,500 maps | 3,110,000 | 5,000,000 |

A simulated player shows length, balance and errors. It cannot show whether the game is
fun or easy to understand.

`matches.mjs` runs 3 matches at once, or as many as `AT_ONCE=6` in front of the command says. Each is `smolcade sim games/smolony --player player.lua --skill
quick`, and the first lines of `player.lua` show how to play one alone.

To time a match:

    cargo run --release --manifest-path experiments/smolony/ticktime/Cargo.toml -- games/smolony 40000 1 experiments/smolony/player.lua average

`crowd.lua` lets 60 units cross the map for ever. It says how to make a game folder of it, to time that instead.

`ticktime.html` does the same in a browser. Its comment says how to open it.
