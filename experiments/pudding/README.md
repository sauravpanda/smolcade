# Second Helping: does it play well, and is its idea worth it?

[Second Helping](../../games/pudding) is a launch-and-upgrade game. You fling a pudding, dive onto things to bounce off them, buy upgrades and go again, until it reaches the cherry at 3000 m. Its idea: your earlier throws fly along as leftovers. Touch one and it comes with you, and a tap hops off it.

All players here are scripts ([player.lua](player.lua)). No person was timed. "Beginner" and "good" are guesses about people.

- **idle** flings, and does nothing in the air
- **wild** presses at random
- **beginner** takes 45 in 100 chances to dive onto something, hops less, and lets go of the spoon a little early
- **good** takes 85 in 100 chances

All of them buy the cheapest upgrade they can pay for. The last two judge a dive exactly and need no time to react, so a person will likely do worse than "good" at first. How much worse is not known.

## The leftovers

The first form was only moving trampolines. A throw hit about one of them, and went 3 to 12% further. That did not matter, so it was changed: a leftover that you touch now trails behind you, and you choose when to hop off it.

Whole games with the final rules, seeds 101 to 140, once with leftovers and once without (medians):

| | with | without |
|---|---|---|
| beginner: a throw | 586 m | 442 m |
| beginner: throws to the cherry | 48 | 66 |
| beginner: time to the cherry | 23:43 | 26:47 |
| good: a throw | 1776 m | 989 m |
| good: throws to the cherry | 18 | 23 |
| good: time to the cherry | 15:58 | 17:56 |

So they were kept. They save weak throws, and they add a decision in the air. They do not change the game beyond recognition: it can be won without them, in 12 to 13% more time. Longer throws also earn more, so part of the difference comes from upgrades that were bought sooner. Whether hopping off your own old throw is fun, only people can say.

## Length

Seeds 101 to 140, median (10% to 90%):

| | good | beginner |
|---|---|---|
| reached the cherry | 40 of 40 | 40 of 40 |
| time | 15:58 (11:07 to 22:49) | 23:43 (19:06 to 31:09) |
| shortest and longest | 5:52 and 28:14 | 11:13 and 34:28 |
| throws | 18 (12 to 24) | 48 (38 to 55) |
| length of a throw | 56 s (16 to 76), longest 88 s | 21 s (9 to 68), longest 89 s |
| coins for a throw | 527 (78 to 946) | 115 (29 to 539) |
| slams in a throw | 26 | 7 |
| first throw | 245 m, 13 s | 128 m, 7 s |

The goal for a throw was 10 to 60 seconds. Many first throws of a beginner are shorter, and many late throws of a good player are longer.

## Does steering matter?

The same upgrades for all, 8 minutes for each of 40 seeds (101 to 140):

| | all at level 0 | all at level 3 |
|---|---|---|
| idle | 144 m | 203 m |
| wild | 139 m | 219 m |
| beginner | 368 m | 1907 m |
| good | 810 m | 2594 m |

A good player gets 5.6 times as far as an idle one with no upgrades, and 12.8 times with some. Upgrades alone do not win: nobody idle or wild reached the cherry. At level 3 the numbers of the good player are held down by the cherry at 3000 m.

## In the browser

[replay.mjs](replay.mjs) plays recorded whole games again, natively and in the browser build. Three were compared, of 21,133, 25,002 and 40,436 ticks. The cherry came at the same tick, and the hashes of the state were equal.

[page.mjs](page.mjs) plays the real page in headless Chrome: by touch at 390 by 844 and at 844 by 390, and by mouse and keys at 1280 by 800. It flings, dives, buys and goes again. All three ran at 60 frames a second, with no frame longer than 17 ms and no page errors. This was a fast Mac. No real phone was tried.

## Run it

```bash
cargo build --release
crates/web/build.sh                                       # for the last two
AT_ONCE=3 node experiments/pudding/games.mjs 40 good beginner --from 101 --fast
AT_ONCE=3 node experiments/pudding/games.mjs 40 good beginner --from 101 --fast --without
AT_ONCE=3 node experiments/pudding/games.mjs 40 --from 101 --fast --same 0 --minutes 8
node experiments/pudding/replay.mjs good101 good102
node experiments/pudding/page.mjs
```

`--fast` ([fast.mjs](fast.mjs)) puts the player inside a copy of the game and leaves out the drawing, because `--player` copies all entities and the whole state on every tick. The rules are the same, and `replay.mjs` proves it: it plays the recordings in the real game.

The pictures of the game are made in [look](look). [ART.md](../../games/pudding/ART.md) says how.
