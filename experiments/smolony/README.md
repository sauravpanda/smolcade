# Measuring Smolony

`games/smolony` is a real-time strategy game of 10 to 15 minutes, too long to judge by
`smolcade test` alone. These scripts play whole matches and time each tick.

    cargo build --release
    node experiments/smolony/matches.mjs 20                       # 20 seeds for each player
    node experiments/smolony/matches.mjs 5 average --minutes      # what happened, by the minute
    node experiments/smolony/matches.mjs 20 quick --from 101      # other seeds

`player.lua` plays by touch only, through the same buttons as a person. `idle` never does
anything, `beginner` acts every 4 seconds, `average` every 1.5 and `quick` every 0.5. The last
two compare the armies before they attack or retreat. After a change of the rules, check that
no match is a stalemate, that `idle` always loses, and how often the others win.

A simulated player shows length, balance and errors. It cannot show whether the game is
fun or easy to understand.

`matches.mjs` runs 3 matches at once, and leaves a game folder for each player in
`target/smolony/`. To time these, or `crowd.lua` (60 units crossing the map):

    cargo run --release --manifest-path experiments/smolony/ticktime/Cargo.toml -- target/smolony/average 20000 1

`ticktime.html` does the same in a browser. Its comment says how to open it.
