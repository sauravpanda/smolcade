# Whack a mole

Touch the mole before it moves, using the pointer.

- There are 9 holes in 3 rows of 3. Their centres are at x = 80, 160 and 240, and at y = 40, 90 and 140. Holes are numbered 1 to 9, left to right and then top to bottom. Draw each hole as a 34 by 34 square.
- One mole, 26 by 26, is always in one of the holes, centred. It starts in a random hole.
- The mole moves to a different random hole every 1 second. It never stays in the same hole.
- Touching the mole scores 1 point. The mole moves to a different random hole at once, and its 1 second starts again.
- A touch anywhere else counts as a miss. Holding the pointer down does nothing more: each touch counts once.
- A game lasts 20 seconds. Then it is over, and touches do nothing until `a` is pressed, which starts a new game.
- Show the score as text in the top left corner and the seconds left as text in the top right corner.

`state` must hold:

| Name | Value |
|---|---|
| `mole` | number of the hole the mole is in, 1 to 9 |
| `score`, `misses` | numbers |
| `seconds_left` | seconds left, rounded up: 20 at the start, 0 when over |
| `over` | true or false |
