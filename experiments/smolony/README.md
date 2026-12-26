# Measuring Smolony

`games/smolony` is a real-time strategy game of about 7 to 19 minutes a match, too long to judge by
`smolcade test` alone. These scripts play whole matches and time each tick.

    cargo build --release
    node experiments/smolony/matches.mjs 20                       # 20 seeds for each player
    node experiments/smolony/matches.mjs 5 average --minutes      # what happened, by the minute
    node experiments/smolony/matches.mjs 20 quick --from 101      # other seeds

`player.lua` plays by touch only, through the same buttons as a person. `idle` never does
anything, `beginner` acts every 4 seconds, `average` every 1.5 and `quick` every 0.5. The last
two compare the armies before they attack or retreat, and `quick` builds a third barracks. After a change of the rules, check that
no match is a stalemate, that `idle` always loses, and how often the others win.

On seeds 301 to 320, which were not used for tuning:

| Player | Won | Length | Median | Under 10 min | 10 to 15 | Over 15 |
|---|---|---|---|---|---|---|
| idle | 0 of 20 | 8:48 to 12:23 | 11:06 | 6 | 14 | 0 |
| beginner | 10 of 20 | 10:24 to 18:08 | 13:51 | 0 | 14 | 6 |
| average | 14 of 20 | 6:33 to 18:47 | 11:46 | 5 | 9 | 6 |
| quick | 17 of 20 | 7:42 to 16:41 | 10:57 | 8 | 8 | 4 |

`quick` looks 3 times as often as `average`, but by minute 8 it has found something to do only
1.5 times as often (134 times against 89). What a player knows to do matters more than its
speed. So when it loses, look at `--minutes` for goods that pile up before changing the rules.

A simulated player shows length, balance and errors. It cannot show whether the game is
fun or easy to understand.

`matches.mjs` runs 3 matches at once, and leaves a game folder for each player in
`target/smolony/`.

The pictures in `games/smolony/art.png` are made by a program, and none come from elsewhere.
`art/models.mjs` builds people and buildings from simple solid shapes, `art/render.mjs` lights
them, and this puts them in one image and lists them in `game.json`, in about 30 seconds:

    node experiments/smolony/art/make.mjs

To time these, or `crowd.lua` (60 units crossing the map):

    cargo run --release --manifest-path experiments/smolony/ticktime/Cargo.toml -- target/smolony/average 20000 1

`ticktime.html` does the same in a browser. Its comment says how to open it.
