# Measuring Underknock

`games/underknock` is a digging game. These scripts play whole games of it:

    cargo build --release
    node experiments/underknock/games.mjs 40                      # 40 seeds for each player
    node experiments/underknock/games.mjs 5 greedy --from 101     # one player, other seeds
    node experiments/underknock/games.mjs 20 poor --echo alone    # without lost diggers waiting below
    node experiments/underknock/games.mjs --check 3               # the copy without a screen plays the same
    node experiments/underknock/lands.mjs 3000                    # can every underground be finished?
    node experiments/underknock/page.mjs                          # the real page, by thumb and by keys
    node experiments/underknock/speed.mjs game.json               # time of a tick in the browser build
    node experiments/underknock/look/make.mjs                     # draws the pictures

`player.lua` plays by keys only. It sees finds in the light of its lamp, near an echo, or after a knock.
`careful` turns home early, `greedy` at the last moment, `average` in between. `poor` sees half as far, reacts
late, never knocks to look around, and sometimes presses the wrong way.

`games.mjs` plays a copy of the game without its screen and sparks, which is about ten times as fast. `--check` plays
both and compares all events and all input.

## Results

40 seeds for each player, 160 games. All of them reached the ending. The middle game, and in
brackets the range without the lowest and highest tenth.

| | careful | average | greedy | poor |
| --- | --- | --- | --- | --- |
| Time to the ending | 29:42 (24:50 to 33:16) | 28:13 (24:26 to 32:00) | 27:04 (23:08 to 30:55) | 33:58 (28:33 to 40:07) |
| Trips in a game | 23 | 22 | 22 | 25 |
| Length of a trip | 1:14 (0:44 to 1:33) | 1:12 (0:44 to 1:31) | 1:09 (0:41 to 1:30) | 1:15 (0:48 to 1:36) |
| Trips lost | 4% | 11% | 19% | 34% |
| Diggers lost, brought home | 1, 1 | 2, 2 | 5, 4 | 11, 8 |
| Money earned after 5 min | 1224 | 893 | 923 | 482 |
| after 10 min | 3852 | 3254 | 3564 | 1565 |
| after 15 min | 8436 | 8691 | 7754 | 3610 |
| after 20 min | 17185 | 16352 | 20433 | 6266 |
| Third layer reached | 1:26 | 1:16 | 1:28 | 2:02 |
| Fourth layer reached | 5:10 | 5:32 | 5:33 | 7:35 |
| Fifth layer reached | 10:15 | 11:00 | 10:25 | 13:30 |

- Being greedy pays a little: a greedy player loses one trip in five and still ends first. Losing costs time, not the game.
- Earlier versions of `player.lua` left a few careful games unfinished, because the script swung between two
  equally good ways for ever. The script was at fault, so it was changed. The rules were not.

## Does the echo help?

20 seeds each, the same seeds in every row. Time to the ending, and trips lost.

| | poor | greedy |
| --- | --- | --- |
| The game as it is | 36:33, 32% | 27:55, 18% |
| `--echo off`: echoes do not save air | 34:31, 35% | 28:06, 19% |
| `--echo alone`: lost diggers do not wait below | 35:24, 35% | 28:59, 17% |

**No measurable difference.** The rows lie within the spread between seeds. A script knows the way anyway and does not
care about Pim. So these numbers do not show that the echo makes the game better. They only show that it does not
make it too easy, and that most lost diggers are brought home (poor: 8 of 11). It stays because the two
doors are built on it, and because it gives a lost trip a next step. Whether it is fun needs people.

## Other checks

- `lands.mjs 3000`: 0 of 3000 undergrounds cannot be finished. 284 finds in each; 15.8% of them need the crown drill or
  the hard knock. 5 of the 15,000 keepsakes are out of reach; none is needed for the ending.
- `games.mjs --check`: the copy without a screen has the same events and the same input as the real game.
- `page.mjs`: 375x812 by thumb (dig, knock, home, buy, dig again) and 1280x800 by keys, no errors on the page, about 2 ms
  of script for each picture. This is headless Chromium on a Mac, not a phone.
- `speed.mjs`, 60,000 ticks: rules and screen take 0.4 ms (99%: 1.5 ms), the list to draw 1.3 ms (99%: 1.6 ms), and the
  final state is the same as in the native game.
