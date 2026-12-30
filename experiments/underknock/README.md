# Measuring Underknock

`games/underknock` is a digging game. These scripts play whole games of it:

    cargo build --release
    node experiments/underknock/games.mjs 40                      # 40 seeds for each player
    node experiments/underknock/games.mjs 5 greedy --from 101     # one player, other seeds
    node experiments/underknock/games.mjs 20 poor --echo alone    # without lost diggers waiting below
    node experiments/underknock/games.mjs --check 3               # the copy without a screen plays the same
    node experiments/underknock/lands.mjs 3000                    # can every underground be finished?
    node experiments/underknock/page.mjs                          # the real page, by thumb and by keys
    node experiments/underknock/look/make.mjs                     # draws the pictures

`player.lua` plays by keys only. It sees finds in the light of its lamp, near an echo, or after a knock.
`careful` turns home early, `greedy` at the last moment, `average` in between. `poor` sees half as far, reacts
late, never knocks to look around, and sometimes presses the wrong way.

`games.mjs` plays a copy of the game without its screen and sparks, which is about ten times as fast. `--check` plays
both and compares all events and all input.

RESULTS
