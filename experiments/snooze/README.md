# Five More Minutes: what was measured

The game is in `games/snooze`. Its numbers are in `games/snooze/rules.lua`, and `games/snooze/ART.md` is about the pictures.

    cargo build --release && crates/web/build.sh
    node experiments/snooze/nights.mjs 40 good average weak        # whole nights, with the simulated player
    node experiments/snooze/bench.mjs                              # what each toy is worth
    node experiments/snooze/bench.mjs pairs                        # what two toys are worth together
    node experiments/snooze/browser.mjs good-1 average-2 weak-3    # native and browser build agree
    node experiments/snooze/page.mjs                               # the real page, by touch and by mouse
    node experiments/snooze/shots.mjs good 33 32300,44350 out       # pictures of chosen moments
    node experiments/snooze/look/make.mjs                          # draws all pictures again, in some minutes

`player.lua` plays by touch only, tapping patches and buttons.

- **good** builds four walls with a gap at alternate ends, puts strong toys in the middle, improves what covers most of the way,
  mostly takes the stronger of the two paths, and snoozes when 8 sleep were lost in half a minute.
- **average** thinks half as often, sets toys beside the way with no plan for a maze, picks toys and paths by chance, and snoozes
  only when woken.
- **weak** sets half of its toys anywhere on the bed and never snoozes.

They are scripts. They do not learn between two tries of the same half minute, as a person does. No person has played the game yet.

## Whole nights, 40 seeds each, on the first bed

| Player | Won | Last wave, median (least) | Snoozes | Length | Who got through |
|---|---|---|---|---|---|
| good | 38 of 40 | 20 (20) | 0.8 | 13:43 | ding 2.0, bin 1.7, chirp 1.4, drip 0.9, tick 0.5 |
| good:snooze=no | 23 of 40 | 20 (4) | 0.0 | 13:33 | bin 1.4, ding 1.3, drip 1.2, chirp 1.0, tick 0.9 |
| average | 25 of 40 | 20 (14) | 2.2 | 12:01 | alarm 2.0, bin 1.8, vacuum 1.2, ding 0.6, rooster 0.3 |
| average:snooze=no | 0 of 40 | 20 (8) | 0.0 | 12:07 | bin 1.8, vacuum 0.8, alarm 0.8, ding 0.6, rooster 0.3 |
| weak | 0 of 40 | 8 (2) | 0.0 | 4:15 | drip 4.5, bin 3.0, ding 2.4, tick 1.7, chirp 1.1 |

A night is about 13 minutes at normal speed. The last column is how many of each noise reached the pillow in a night, with those that a snooze undid.

## Does turning back time make the game better?

The control is the same game, but a snooze brings no ghosts:

| Player | Won | Last wave, median (least) | Snoozes | Length | Who got through |
|---|---|---|---|---|---|
| good | 24 of 40 | 20 (4) | 1.3 | 13:35 | ding 3.8, drip 3.1, chirp 2.4, bin 2.3, tick 1.6 |
| average | 0 of 40 | 20 (8) | 3.0 | 12:07 | alarm 3.2, bin 3.0, ding 1.4, drip 1.3, vacuum 1.1 |

Without ghosts a snooze is worth nothing to the good player: 24 of 40, against 23 without any snooze. With ghosts it is 38. For
the average player it is 25 against 0. So the ghosts make the twist, not the way back alone.

A snooze helps a short way more than a long maze: in 30 seconds a boss walks all of a straight way, but only about a third of a maze. Ghosts
that stay for 45 or 60 seconds were tried. With an earlier balance that made it worse: the player without a maze then won 16 of 16 nights.

## No toy wins alone

| Player | Won | Last wave, median (least) | Snoozes | Length | Who got through |
|---|---|---|---|---|---|
| good:only=jar | 0 of 40 | 12 (10) | 3.0 | 6:57 | bin 28.5, drip 6.4, ding 4.2, chirp 2.8, tick 1.4 |
| good:only=sock | 0 of 40 | 12 (9) | 3.0 | 6:22 | bin 21.6, drip 7.3, tick 5.1, ding 2.1, ringer 1.2 |
| good:only=globe | 0 of 40 | 2 (2) | 3.0 | 0:43 | drip 44.2 |
| good:only=jack | 0 of 40 | 8 (8) | 3.0 | 4:19 | chirp 37.7, rooster 1.0, ding 0.7, bin 0.5, mug 0.3 |
| good:only=fan | 0 of 40 | 9 (7) | 3.0 | 4:38 | tick 15.1, bin 9.8, ding 6.4, chirp 4.7, drip 2.8 |
| good:only=box | 0 of 40 | 2 (2) | 3.0 | 0:40 | drip 44.1 |

## What is missed when it is left out

Without snoozes, because they hide small differences. With all six toys it is 23 of 40.

| Player | Won | Last wave, median (least) | Snoozes | Length | Who got through |
|---|---|---|---|---|---|
| good:snooze=no:without=jar | 0 of 40 | 17 (7) | 0.0 | 10:02 | ding 2.3, drip 1.4, bin 1.1, rooster 1.0, tick 0.8 |
| good:snooze=no:without=sock | 14 of 40 | 20 (4) | 0.0 | 13:39 | chirp 2.8, ding 1.9, ringer 1.8, mug 1.3, drip 0.8 |
| good:snooze=no:without=globe | 0 of 40 | 18 (6) | 0.0 | 10:25 | chirp 8.8, ding 4.6, bin 1.8, ringer 1.3, drip 0.8 |
| good:snooze=no:without=jack | 5 of 40 | 20 (4) | 0.0 | 14:08 | ding 2.1, bin 1.1, drip 1.1, ringer 1.1, vacuum 0.8 |
| good:snooze=no:without=fan | 28 of 40 | 20 (5) | 0.0 | 13:16 | ding 1.4, bin 1.1, mug 0.8, ringer 0.7, chirp 0.7 |
| good:snooze=no:without=box | 0 of 40 | 20 (4) | 0.0 | 11:45 | ringer 1.7, drip 1.6, bin 1.5, ding 1.2, chirp 1.2 |

Five toys are missed. **The fan is not**: the player does a little better without it. It helps in the smaller measurements below, so
it does something, but this player does not get its price back.

## Always the same path (12 seeds)

| Player | Won | Last wave, median (least) | Snoozes | Length | Who got through |
|---|---|---|---|---|---|
| good:path=jar1 | 12 of 12 | 20 (20) | 0.4 | 13:45 | bin 3.3, ding 1.9, tick 0.8, drip 0.3, vacuum 0.1 |
| good:path=jar2 | 10 of 12 | 20 (20) | 1.1 | 13:39 | ding 1.5, bin 1.3, chirp 1.0, tick 0.8, ringer 0.8 |
| good:path=sock1 | 12 of 12 | 20 (20) | 1.0 | 13:45 | ding 2.3, chirp 2.3, ringer 1.1, bin 0.9, drip 0.7 |
| good:path=sock2 | 12 of 12 | 20 (20) | 0.6 | 13:41 | drip 1.1, chirp 1.1, ding 1.0, bin 0.9, ringer 0.5 |
| good:path=globe1 | 12 of 12 | 20 (20) | 0.5 | 13:32 | chirp 2.3, ding 1.0, tick 0.8, drip 0.5, ringer 0.4 |
| good:path=globe2 | 11 of 12 | 20 (20) | 1.0 | 13:47 | bin 2.9, ding 2.4, ringer 0.9, chirp 0.7, drip 0.5 |
| good:path=jack1 | 8 of 12 | 20 (20) | 1.6 | 14:00 | alarm 1.2, ding 1.0, bin 0.9, vacuum 0.6, drip 0.5 |
| good:path=jack2 | 12 of 12 | 20 (20) | 0.3 | 13:35 | chirp 1.1, ding 1.0, bin 0.9, drip 0.5, ringer 0.3 |
| good:path=fan1 | 12 of 12 | 20 (20) | 0.7 | 13:35 | ding 1.3, chirp 1.1, bin 0.9, ringer 0.8, drip 0.5 |
| good:path=fan2 | 10 of 12 | 20 (20) | 0.8 | 13:28 | chirp 1.1, ding 1.0, bin 0.9, ringer 0.7, alarm 0.6 |
| good:path=box1 | 12 of 12 | 20 (20) | 0.6 | 13:41 | drip 1.1, chirp 1.1, ding 1.0, bin 0.9, ringer 0.5 |
| good:path=box2 | 11 of 12 | 20 (20) | 1.0 | 13:39 | chirp 1.1, ding 1.0, ringer 0.9, bin 0.9, drip 0.5 |

## The other beds, and endless

| Player | Won | Last wave, median (least) | Snoozes | Length | Who got through |
|---|---|---|---|---|---|
| good:bed=2 | 24 of 40 | 20 (7) | 2.4 | 13:45 | drip 9.6, tick 4.9, ringer 3.0, ding 2.7, bin 2.7 |
| average:bed=2 | 0 of 40 | 9 (4) | 3.0 | 4:52 | bin 7.0, drip 6.3, ding 4.2, tick 3.3, chirp 2.2 |
| good:bed=3 | 33 of 40 | 20 (16) | 2.1 | 13:31 | chirp 16.3, drip 4.0, ding 3.9, bin 2.0, ringer 0.6 |
| average:bed=3 | 1 of 40 | 14 (9) | 3.0 | 8:10 | chirp 8.8, bin 7.8, ding 2.3, drip 2.1, vacuum 1.5 |

| Player | Won | Last wave, median (least) | Snoozes | Length | Who got through |
|---|---|---|---|---|---|
| good:endless=yes | 0 of 40 | 29 (20) | 3.0 | 18:53 | chirp 10.5, drip 5.6, tick 4.5, mug 4.4, ding 3.9 |

The second and third bed are much harder for a player without a maze.

## What toys are worth: `bench.mjs`

One late wave comes into a fixed maze, with 1,000 more buttons spent on one path of one toy. The number is how many times their normal
life the noises may have before 10 sleep are lost. 0.40 is the lowest that is measured.

| Bought | Life it holds | Against ringers, flocks, bins, a crowd |
|---|---|---|
| nothing | 0.48 (0% more) | 0.40, 0.40, 0.85, 0.40 |
| jar 1 | 0.53 (10% more) | 0.40, 0.40, 1.02, 0.48 |
| jar 2 | 0.64 (33% more) | 0.48, 0.40, 1.48, 0.58 |
| sock 1 | 1.23 (156% more) | 0.85, 1.02, 2.60, 1.02 |
| sock 2 | 2.06 (329% more) | 1.23, 1.79, 4.56, 1.79 |
| globe 1 | 1.17 (144% more) | 0.40, 1.79, 3.78, 0.70 |
| globe 2 | 0.77 (60% more) | 0.48, 0.40, 2.60, 0.70 |
| jack 1 | 1.35 (181% more) | 1.23, 0.40, 4.56, 1.48 |
| jack 2 | 1.23 (156% more) | 1.02, 0.40, 3.78, 1.48 |
| fan 1 | 1.07 (123% more) | 0.58, 1.02, 2.60, 0.85 |
| fan 2 | 0.53 (10% more) | 0.40, 0.40, 1.02, 0.48 |
| box 1 | 0.70 (46% more) | 0.48, 0.40, 1.79, 0.70 |
| box 2 | 0.58 (21% more) | 0.40, 0.40, 1.23, 0.58 |

Two toys side by side with 1,600 buttons, half each, after five toys that get all of it:

| Bought | Life it holds | Against ringers, flocks, bins, a crowd |
|---|---|---|
| jar 1 | 0.64 | 0.58, 0.48, 1.02, 0.58 |
| sock 1 | 1.87 | 1.48, 1.48, 3.78, 1.48 |
| sock 2 | 3.14 | 1.79, 2.60, 6.63, 3.14 |
| jack 1 | 1.96 | 2.16, 0.40, 6.63, 2.60 |
| jack 2 | 1.63 | 1.79, 0.40, 4.56, 2.16 |
| sock 1 + globe 1 | 2.48 | 1.23, 3.14, 6.63, 1.48 |
| sock 2 + globe 2 | 4.78 | 3.78, 4.56, 6.63, 4.56 |
| jack 1 + globe 2 | 1.87 | 1.79, 0.40, 6.63, 2.60 |
| jack 2 + box 1 | 1.63 | 1.48, 0.40, 5.50, 2.16 |
| sock 1 + box 1 | 2.16 | 1.48, 1.79, 4.56, 1.79 |
| jack 1 + fan 1 | 1.87 | 1.48, 0.70, 6.63, 1.79 |
| jack 1 + fan 2 | 1.87 | 1.79, 0.40, 6.63, 2.60 |
| sock 2 + fan 2 | 3.44 | 2.16, 3.14, 6.63, 3.14 |

Sock and globe are the best pair: sparks jump further among the cold. The paths that only help others (Fresh air, Deep freeze, Encore) show little alone.

**Is a maze worth its walls?** The same 3,700 buttons in three ways:

| Bought | Life it holds | Against ringers, flocks, bins, a crowd, the big alarm |
|---|---|---|
| a maze of four walls | 5.27 (0% more) | 3.40, 11.66, 24.77, 3.90, 1.06 |
| two walls | 5.49 (4% more) | 6.30, 7.22, 23.13, 5.88, 0.81 |
| a straight way | 6.47 (23% more) | 5.13, 12.49, 28.40, 5.88, 1.06 |

Not against crowds: toys that help each other do best close together. A maze is better against single strong noises for toys that hit one at a time. In
whole nights this decides: without snoozes, the player with a maze wins 23 of 40 and the one without wins none, mostly because of the bosses.
Two rules came from this: waves come in bunches (`R.TIGHT`), and the big alarm wakes the sleeper at once.

## Found on the way

- Fans and globes could hold noises for ever. Now a noise must walk a while before it can be blown or stopped again (`R.BLOW_AGAIN`), and a test checks it.
- The first toys matter much. The good player did better without socks, until it bought its first one a little later and fewer in all.

## Browser

Five whole nights (61,200 ticks each) end with the same state hash natively and in the browser build. On the real page, by touch at 390x844 and by mouse
at 1280x800, headless Chrome reports no errors. A patch is 39 pixels wide on that phone. With a crowd and a finished maze a tick takes 0.7 ms (99%: 3.1 ms),
and frames come every 16.7 ms (99%: 18.8 ms). That was on a Mac, not on a phone.
