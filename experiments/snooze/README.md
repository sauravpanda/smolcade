# Five More Minutes: what was measured

The game is in `games/snooze`. Its numbers are in `games/snooze/rules.lua`, and `games/snooze/ART.md` is about the pictures.

    cargo build --release && crates/web/build.sh
    node experiments/snooze/nights.mjs 40 good average weak        # whole nights, with the simulated player
    node experiments/snooze/bench.mjs                              # what each toy is worth
    node experiments/snooze/bench.mjs pairs                        # what two toys are worth together
    node experiments/snooze/browser.mjs good-1 average-2 weak-3    # native and browser build agree
    node experiments/snooze/page.mjs                               # the real page, by touch and by mouse
    node experiments/snooze/shots.mjs good 5 12000,43700 out       # pictures of chosen moments
    node experiments/snooze/look/make.mjs                          # draws all pictures again, in some minutes

`player.lua` plays by touch only, tapping patches and buttons.

- **good** builds four walls with a gap at alternate ends, puts strong toys in the middle, improves what covers most of the way,
  and snoozes when 8 sleep were lost in half a minute.
- **average** thinks half as often, builds half of the same walls, picks toys and improvements by chance, and snoozes only when woken.
- **weak** sets toys anywhere beside the way, never makes a maze and never snoozes.
