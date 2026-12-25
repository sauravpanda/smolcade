Build the game described below. Hidden automatic tests will play it afterwards, so follow the description exactly. The game succeeds only if every test passes. The tests check what the description says, with a small tolerance on positions and timing.

These rules hold for every game:

- The screen is 320 by 180 pixels, with the background colour #101820. x grows to the right and y grows downward.
- The game runs at 60 ticks per second. It starts at once, without a title screen or a key press.
- The buttons are `up`, `down`, `left`, `right`, `a` and `b`. The pointer is a mouse button or a finger. A touch lasts at least 3 ticks.
- Two things touch when their rectangles overlap.
- Keep the values that the description lists in the global `state`, under exactly those names. They must be right after every tick, including the first. You may keep other values there too.
- Really draw what you report in `state`, with colours that stand out from the background. The tests look at the screen as well. Do not draw anything that the description does not mention.

When you are done, stop. Do not ask questions: nobody will answer.
