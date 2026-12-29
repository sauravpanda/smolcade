# Measuring Wickwork

`games/factory` is a small factory game. `DESIGN.md` says what it should be. These scripts play whole games of it:

    cargo build --release
    node experiments/factory/games.mjs 20                         # 20 seeds for each player
    node experiments/factory/games.mjs 5 quick --from 101         # one player, other seeds
    node experiments/factory/browser.mjs quick101 messy101        # the same games in the browser build
    node experiments/factory/full.mjs                             # the fullest map there can be, for its speed
    node experiments/factory/look/make.mjs                        # draws the pictures

`player.lua` plays by touch only: it taps the same buttons and drags the same belts as a person. It looks for a
layout by trying many, so it plans better than most people. `beginner` is slow, `average` and `quick` are faster, and
`messy` taps and drags at random for the first two minutes, then has to play on from what that left.

On seeds 101 to 120, which were not used for tuning:

| Player | Won | Time | Median | Goods lost or doubled |
|---|---|---|---|---|
| beginner | 20 of 20 | 20:25 to 33:18 | 21:24 | 0 |
| average | 20 of 20 | 15:35 to 16:29 | 15:56 | 0 |
| quick | 20 of 20 | 10:49 to 11:13 | 11:02 | 0 |
| messy | 20 of 20 | 17:46 to 19:02 | 18:28 | 0 |

Median time of each goal, with the longest in brackets:

| Goal | beginner | average | quick | messy |
|---|---|---|---|---|
| 1 wax | 0:59 (1:15) | 0:34 (0:41) | 0:18 (0:21) | 2:59 (3:05) |
| 2 candles | 1:56 (2:10) | 1:25 (1:31) | 0:51 (0:55) | 1:26 (1:35) |
| 3 glass | 2:02 (2:15) | 1:13 (1:20) | 0:43 (0:46) | 1:13 (1:20) |
| 4 lamps | 2:51 (3:02) | 2:00 (2:08) | 1:29 (1:32) | 1:59 (2:09) |
| 5 lamps in a minute | 2:25 (2:42) | 1:39 (1:46) | 1:09 (1:13) | 1:40 (1:49) |
| 6 mirrors | 2:51 (3:05) | 2:02 (2:10) | 1:34 (1:37) | 2:03 (2:14) |
| 7 lanterns | 3:10 (3:21) | 2:17 (2:24) | 1:42 (1:45) | 2:18 (2:23) |
| 8 lanterns in a minute | 0:42 (0:42) | 1:58 (2:06) | 1:19 (1:24) | 1:57 (2:04) |
| 9 beacons | 4:27 (16:25) | 2:47 (2:54) | 1:55 (1:58) | 2:48 (3:01) |

The two long beginner games (seeds 101 and 118) had a jam. The player set down a digger beside a belt that already
ran, and some wax got onto it before the digger had its own belt. The lightsmith cannot use wax, so it stood
still. Its bubble shows the wax, and removing that belt clears it. The simulated player builds everything
once more instead, with the same risk, and needed 2 and 4 rounds.

**The fullest map.** All 130 tiles of land are crossings with four goods each, all moving: about 840 entities of the 1000
allowed. In Chromium on a laptop with an M-series chip, busy with other work: 60 frames a second over 15 s, the longest
frame 18.7 ms. A tick took 2.2 ms (median; 99%: 2.4, worst 8.2) and the list of what to draw 1.8 ms (worst 3.9), of
the 16.7 ms there are. No phone was measured. A usual factory at the end has under 200 entities.
